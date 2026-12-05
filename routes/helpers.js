import { asyncRoute } from "../controllers/http.js";
import { authenticate, requireRole } from "../middleware/auth.js";

export const roles = (...allowed) => [authenticate, requireRole(...allowed)];
export { asyncRoute };
