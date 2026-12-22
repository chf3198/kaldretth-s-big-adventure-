import { getProviderStatuses, getSessionUser } from "../../_lib/auth";
import { json } from "../../_lib/http";
import type { Env } from "../../_lib/types";

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const [user, providers] = await Promise.all([
    getSessionUser(env, request),
    Promise.resolve(getProviderStatuses(env)),
  ]);
  return json({
    authenticated: Boolean(user),
    user,
    providers,
  });
};
