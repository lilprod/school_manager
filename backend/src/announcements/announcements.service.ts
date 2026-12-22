import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AnnouncementAudience } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.js';
import type { CreateAnnouncementDto } from './dto/create-announcement.dto.js';

const authorSelect = {
  id: true,
  firstName: true,
  lastName: true,
  role: true,
} as const;

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  async create(schoolId: string, authorId: string, dto: CreateAnnouncementDto) {
    const audience = dto.audience ?? AnnouncementAudience.ALL;
    const author = await this.prisma.user.findUnique({ where: { id: authorId } });
    if (!author) {
      throw new NotFoundException('Auteur introuvable.');
    }

    if (dto.classGroupId) {
      const classGroup = await this.prisma.classGroup.findFirst({
        where: { id: dto.classGroupId, schoolId },
      });
      if (!classGroup) {
        throw new NotFoundException('Classe introuvable dans votre école.');
      }
    }

    if (author.role === 'TEACHER') {
      await this.assertTeacherCanTarget(authorId, audience, dto.classGroupId);
    }

    const announcement = await this.prisma.announcement.create({
      data: {
        schoolId,
        authorId,
        title: dto.title,
        content: dto.content,
        audience,
        classGroupId: dto.classGroupId,
      },
      include: { author: { select: authorSelect } },
    });

    if (this.push.enabled) {
      void this.recipientIds(schoolId, authorId, audience, dto.classGroupId)
        .then((ids) =>
          this.push.notifyUsers(ids, {
            title: announcement.title,
            body: `Nouvelle annonce de ${announcement.author.firstName} ${announcement.author.lastName}`,
            url: '/announcements',
          }),
        )
        .catch(() => undefined);
    }
    return announcement;
  }

  /**
   * Utilisateurs pour qui l'annonce est visible (mêmes règles que `findAllForUser`
   * / `findAllForParent`) : administrateurs et enseignants de l'école, plus les
   * élèves et/ou parents de l'audience ciblée, limités aux membres de la classe
   * si l'annonce en cible une. L'auteur n'est pas notifié.
   */
  private async recipientIds(
    schoolId: string,
    authorId: string,
    audience: AnnouncementAudience,
    classGroupId?: string,
  ): Promise<string[]> {
    const ids = new Set<string>();
    const staff = await this.prisma.user.findMany({
      where: { schoolId, isActive: true, role: { in: ['ADMIN', 'TEACHER'] } },
      select: { id: true },
    });
    staff.forEach((u) => ids.add(u.id));

    const wantsStudents = audience === AnnouncementAudience.ALL || audience === AnnouncementAudience.STUDENT;
    const wantsParents = audience === AnnouncementAudience.ALL || audience === AnnouncementAudience.PARENT;

    if (classGroupId) {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { classGroupId },
        select: {
          student: {
            select: { userId: true, guardians: { select: { parent: { select: { userId: true } } } } },
          },
        },
      });
      for (const e of enrollments) {
        if (wantsStudents) ids.add(e.student.userId);
        if (wantsParents) e.student.guardians.forEach((g) => ids.add(g.parent.userId));
      }
    } else {
      if (wantsStudents) {
        const students = await this.prisma.user.findMany({
          where: { schoolId, isActive: true, role: 'STUDENT' },
          select: { id: true },
        });
        students.forEach((u) => ids.add(u.id));
      }
      if (wantsParents) {
        const parents = await this.prisma.parentProfile.findMany({
          where: { children: { some: { student: { user: { schoolId } } } }, user: { isActive: true } },
          select: { userId: true },
        });
        parents.forEach((p) => ids.add(p.userId));
      }
    }

    ids.delete(authorId);
    return [...ids];
  }

  async findAllForUser(schoolId: string, user: AuthenticatedUser) {
    if (user.role === 'ADMIN' || user.role === 'TEACHER') {
      return this.prisma.announcement.findMany({
        where: { schoolId },
        include: { author: { select: authorSelect } },
        orderBy: { publishedAt: 'desc' },
      });
    }

    const classGroupIds = await this.resolveClassGroupIds(schoolId, user);
    const audiences = [AnnouncementAudience.ALL, this.roleToAudience(user.role)];

    // Une annonce ciblant une classe n'est visible que par les membres de cette classe.
    return this.prisma.announcement.findMany({
      where: {
        schoolId,
        OR: [
          { classGroupId: null, audience: { in: audiences } },
          ...(classGroupIds.length > 0 ? [{ classGroupId: { in: classGroupIds }, audience: { in: audiences } }] : []),
        ],
      },
      include: { author: { select: authorSelect } },
      orderBy: { publishedAt: 'desc' },
    });
  }

  /**
   * Un parent peut avoir des enfants dans plusieurs écoles : on agrège les
   * annonces de chacune (audience ALL, PARENT, ou classe d'un de ses enfants).
   */
  async findAllForParent(user: AuthenticatedUser) {
    const children = await this.prisma.studentProfile.findMany({
      where: { guardians: { some: { parent: { userId: user.id } } } },
      include: {
        user: { select: { schoolId: true } },
        enrollments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    const classGroupIdsBySchool = new Map<string, string[]>();
    for (const child of children) {
      const schoolId = child.user.schoolId;
      if (!schoolId) {
        continue;
      }
      const ids = classGroupIdsBySchool.get(schoolId) ?? [];
      ids.push(...child.enrollments.map((e) => e.classGroupId));
      classGroupIdsBySchool.set(schoolId, ids);
    }

    if (classGroupIdsBySchool.size === 0) {
      return [];
    }

    return this.prisma.announcement.findMany({
      where: {
        OR: Array.from(classGroupIdsBySchool, ([schoolId, classGroupIds]) => ({
          schoolId,
          OR: [
            { classGroupId: null, audience: { in: [AnnouncementAudience.ALL, AnnouncementAudience.PARENT] } },
            ...(classGroupIds.length > 0
              ? [
                  {
                    classGroupId: { in: classGroupIds },
                    audience: { in: [AnnouncementAudience.ALL, AnnouncementAudience.PARENT] },
                  },
                ]
              : []),
          ],
        })),
      },
      include: { author: { select: authorSelect }, school: { select: { id: true, name: true } } },
      orderBy: { publishedAt: 'desc' },
    });
  }

  async remove(schoolId: string, id: string) {
    const announcement = await this.prisma.announcement.findFirst({ where: { id, schoolId } });
    if (!announcement) {
      throw new NotFoundException('Annonce introuvable.');
    }
    await this.prisma.announcement.delete({ where: { id } });
  }

  private roleToAudience(role: AuthenticatedUser['role']): AnnouncementAudience {
    if (role === 'STUDENT' || role === 'PARENT' || role === 'TEACHER' || role === 'ADMIN') {
      return AnnouncementAudience[role];
    }
    // SUPER_ADMIN n'a pas d'équivalent dans AnnouncementAudience : ne correspondra à aucune cible.
    return AnnouncementAudience.ALL;
  }

  private async resolveClassGroupIds(schoolId: string, user: AuthenticatedUser): Promise<string[]> {
    if (user.role === 'STUDENT') {
      const student = await this.prisma.studentProfile.findFirst({
        where: { userId: user.id, user: { schoolId } },
        include: { enrollments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
      return student ? student.enrollments.map((e) => e.classGroupId) : [];
    }

    if (user.role === 'PARENT') {
      const parentProfile = await this.prisma.parentProfile.findUnique({ where: { userId: user.id } });
      if (!parentProfile) {
        return [];
      }
      const children = await this.prisma.studentProfile.findMany({
        where: { guardians: { some: { parentId: parentProfile.id } }, user: { schoolId } },
        include: { enrollments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
      return children.flatMap((child) => child.enrollments.map((e) => e.classGroupId));
    }

    return [];
  }

  private async assertTeacherCanTarget(
    authorId: string,
    audience: AnnouncementAudience,
    classGroupId?: string,
  ): Promise<void> {
    if (audience !== AnnouncementAudience.STUDENT && audience !== AnnouncementAudience.PARENT) {
      throw new ForbiddenException(
        'Un enseignant ne peut cibler que les élèves ou les parents d\'une classe qui lui est assignée.',
      );
    }
    if (!classGroupId) {
      throw new ForbiddenException('Un enseignant doit préciser la classe ciblée.');
    }

    const teacherProfile = await this.prisma.teacherProfile.findUnique({ where: { userId: authorId } });
    if (!teacherProfile) {
      throw new ForbiddenException('Profil enseignant introuvable.');
    }

    const assignment = await this.prisma.teacherAssignment.findFirst({
      where: { teacherId: teacherProfile.id, classGroupId },
    });
    if (!assignment) {
      throw new ForbiddenException('Vous n\'êtes pas assigné à cette classe.');
    }
  }
}
