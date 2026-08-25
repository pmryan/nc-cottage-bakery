import { handlers } from "@/lib/auth";

// Force Node.js runtime - Auth.js does not support Edge runtime well
export const runtime = "nodejs";

export const { GET, POST } = handlers;