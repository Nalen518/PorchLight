// Paths nobody should reach: they answer with the normal 404 (src/proxy.ts).
const SENSITIVE =
  /^\/(admin|administrator|wp-admin|wp-login|wp-content|phpmyadmin|dashboard|console|manage|internal|debug|private|backup|config|server-status|actuator|api\/(admin|internal|debug))(\/|$)|\/\.(env|git|svn|aws|ssh|ht)|\.(sql|bak|old|swp|pem|key|log|map)$|^\/(spike|e2e|docs|backend)(\/|$)/i;

export const isSensitivePath = (path: string) => SENSITIVE.test(path);
