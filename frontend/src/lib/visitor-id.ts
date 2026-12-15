// The visitor cookie must be one of our UUIDs; anything else is replaced (src/lib/openui.ts).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isVisitorId = (id: string | undefined): id is string => !!id && UUID.test(id);
