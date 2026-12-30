import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	// Redundant with hooks.server.ts: fail closed if this layout is ever reached
	// without a valid session.
	if (!locals.admin) redirect(303, '/admin/login');
	return { expiresAt: locals.admin.exp };
};
