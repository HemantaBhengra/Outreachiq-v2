import { QueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      // A 4xx answer stays the same, so only retry outages.
      retry: (failures, error) => {
        const status = isAxiosError(error) ? (error.response?.status ?? 500) : 400;
        return status >= 500 && failures < 2;
      },
    },
  },
});
