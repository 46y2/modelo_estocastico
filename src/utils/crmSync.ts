/**
 * Emits a structured CRM event to the parent frame using an explicit targetOrigin
 * instead of wildcard '*' to prevent leaking simulation payloads to untrusted origins.
 * Uses VITE_CRM_TARGET_ORIGIN when configured (http/https), otherwise same-origin.
 */
export function postCrmMessage(type: string, payload: unknown): boolean {
  if (typeof window === 'undefined' || !window.parent || window.parent === window) {
    return false;
  }

  const configuredOrigin = (import.meta.env.VITE_CRM_TARGET_ORIGIN as string | undefined)?.trim();
  const targetOrigin =
    configuredOrigin && /^https?:\/\//i.test(configuredOrigin)
      ? configuredOrigin
      : window.location.origin;

  try {
    window.parent.postMessage({ type, payload }, targetOrigin);
    return true;
  } catch {
    return false;
  }
}
