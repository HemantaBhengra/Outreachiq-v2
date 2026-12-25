import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "../../lib/queryClient";
import { session } from "../../lib/session";
import { authApi } from "../../services/auth";

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: authApi.me });

/** Signs out in this browser even if the API cannot be reached to revoke the token. */
export const useLogout = () =>
  useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      session.setToken(null);
      queryClient.clear();
    },
  });
