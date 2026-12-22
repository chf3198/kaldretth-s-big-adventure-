import { getProviderStatuses } from "../../_lib/auth";
import { json } from "../../_lib/http";
import type { Env } from "../../_lib/types";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const providers = getProviderStatuses(env);
  return json({
    providers,
    anyConfigured: providers.some((p) => p.configured),
  });
};
