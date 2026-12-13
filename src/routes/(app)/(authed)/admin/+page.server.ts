import { fail } from '@sveltejs/kit';

import { register } from '#lib/server/auth.ts';
import prisma from '#lib/server/prisma.ts';
import taskDefinitions from '#lib/server/tasks/definitions/index.ts';
import { getLogFiles, getLogZips } from '#lib/server/utils.ts';
import { ROLE } from '#lib/shared/consts.ts';

export const actions = {
  create: async ({ request, locals }) => {
    if (locals.user?.role === ROLE.USER) {
      return fail(403, { error: 'You must be an admin to access this page' });
    }

    const form = await request.formData();
    const email = form.get('email')?.toString();
    const username = form.get('username')?.toString();
    const password = form.get('password')?.toString();
    const admin = form.get('admin')?.toString() === 'on';

    if (!email || !username || !password) {
      return fail(400, { error: 'Email, username, password required!' });
    }

    try {
      await register(email, password, password, username, admin ? ROLE.ADMIN : ROLE.USER);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      return fail(400, { error: err?.message });
    }

    return {
      success: true
    };
  },
  update: async ({ request, locals }) => {
    if (locals.user?.role === ROLE.USER) {
      return fail(403, { error: 'You must be an admin to access this page' });
    }

    const form = await request.formData();
    const id = form.get('id')?.toString();
    const email = form.get('email')?.toString();
    const username = form.get('username')?.toString();
    const admin = form.get('admin')?.toString() === 'on';

    if (!id || !email || !username) {
      return fail(400, { error: 'Id, email, username required!' });
    }

    const userWithEmail = await prisma.user.findUnique({ where: { email, AND: { NOT: { id } } } });
    const userWithUsername = await prisma.user.findUnique({
      where: { username, AND: { NOT: { id } } }
    });

    if (userWithEmail || userWithUsername) {
      return fail(400, { error: `user already exists: ${userWithEmail ? 'email' : 'username'}` });
    }

    try {
      await prisma.user.update({
        where: {
          id,
          NOT: { role: ROLE.OWNER }
        },
        data: {
          email,
          username,
          role: admin ? ROLE.ADMIN : ROLE.USER
        }
      });
    } catch (err: unknown) {
      console.error(err);
      return fail(400, { error: "Couldn't update user" });
    }

    return {
      success: true
    };
  },
  delete: async ({ request, locals }) => {
    if (locals.user?.role === ROLE.USER) {
      return fail(403, { error: 'You must be an admin to access this page' });
    }

    const form = await request.formData();
    const id = form.get('id')?.toString();

    if (!id) {
      return fail(400, { error: 'id is required' });
    }

    try {
      await prisma.user.delete({
        where: {
          id,
          AND: {
            NOT: {
              role: ROLE.OWNER
            }
          }
        }
      });
    } catch (err: unknown) {
      console.error(err);
      return fail(400, { error: "Couldn't delete user" });
    }

    return {
      success: true
    };
  }
};

export const load = async ({ locals }) => {
  if (locals.user?.role === ROLE.USER) {
    return fail(403, { error: 'You must be an admin to access this page' });
  }

  const users = await prisma.user.findMany({
    where: { id: { not: locals.user?.id }, AND: { NOT: { role: ROLE.OWNER } } },
    select: { id: true, email: true, username: true, role: true, createdAt: true, updatedAt: true }
  });

  const logFiles = await getLogFiles();
  const logZips = await getLogZips();
  const tasks = taskDefinitions.map(({ taskId, label, description }) => ({
    taskId,
    label,
    description
  }));

  return {
    user: locals.user,
    users,
    title: 'Admin dashboard',
    tasks,
    logFiles,
    logZips
  };
};
