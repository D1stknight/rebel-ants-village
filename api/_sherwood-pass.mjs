// Who may walk into Sherwood without a Sherwood Rebel: Miguel, signed in with his own account (the one saved as Ant-Thony's
// dad, anthony:creator:v1). Admins too, where the caller has checked that.
import { isCreator } from './_anthony.mjs';
export async function mayVisit(s) {
  if (!s?.u) return false;
  try { return !!(await isCreator({ signedIn: true, userId: s.u, discordId: s.d })); } catch (e) { return false; }
}
