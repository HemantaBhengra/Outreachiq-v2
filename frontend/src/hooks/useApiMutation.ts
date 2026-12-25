import { useMutation, useQueryClient } from "@tanstack/react-query";

/**
 * A change on the server. Afterwards everything on screen is loaded again,
 * because one change often affects several lists and counts.
 */
export function useApiMutation<Input, Output>(
  mutationFn: (input: Input) => Promise<Output>,
  onSuccess?: (output: Output) => void
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (output) => {
      onSuccess?.(output);
      return queryClient.invalidateQueries();
    },
  });
}
