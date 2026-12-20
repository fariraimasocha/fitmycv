"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { requestJson } from "@/lib/request-json";

export function useAutopilot({ enabled = true } = {}) {
  return useQuery({
    queryKey: ["autopilot"],
    queryFn: () => requestJson("/api/autopilot"),
    enabled,
  });
}

export function useAutopilotActivity({ enabled = true } = {}) {
  return useQuery({
    queryKey: ["autopilot-activity"],
    queryFn: () => requestJson("/api/autopilot/activity"),
    enabled,
  });
}

export function useUpdateAutopilot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => requestJson("/api/autopilot", { method: "PUT", body: patch }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["autopilot"] }),
    onError: (error) => toast.error(error.message),
  });
}

export function useDisconnectGmail() {
  const queryClient = useQueryClient();
  const t = useTranslations("dashboard.autopilot");
  return useMutation({
    mutationFn: () => requestJson("/api/autopilot/gmail", { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["autopilot"] });
      toast.success(t("gmail.disconnected"));
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useRunAutopilot() {
  const queryClient = useQueryClient();
  const t = useTranslations("dashboard.autopilot");
  return useMutation({
    mutationFn: () => requestJson("/api/autopilot/run", { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["autopilot"] });
      queryClient.invalidateQueries({ queryKey: ["autopilot-activity"] });
      toast.success(t("activity.ran"));
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useInboxAction() {
  const queryClient = useQueryClient();
  const t = useTranslations("dashboard.autopilot");
  return useMutation({
    mutationFn: ({ id, ...body }) =>
      requestJson(`/api/autopilot/inbox/${id}`, { method: "POST", body }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["autopilot-activity"] });
      queryClient.invalidateQueries({ queryKey: ["autopilot"] });
      toast.success(variables.action === "link" ? t("inbox.linked") : t("inbox.ignored"));
    },
    onError: (error) => toast.error(error.message),
  });
}
