import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationsAPI } from "./api";

const KEY = ["notifications"] as const;
const POLL_MS = 30_000;

// Unread count for the bell badge. Refreshed every 30 seconds while the tab is visible and when it regains focus.
export const useUnreadCount = (enabled: boolean) =>
  useQuery({
    queryKey: [...KEY, "unread"],
    queryFn: notificationsAPI.unreadCount,
    select: (data) => data.unreadCount,
    enabled,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
  });

export const useNotificationList = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: [...KEY, "list"],
    queryFn: ({ pageParam }) => notificationsAPI.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  });

export function useNotificationActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  return {
    markRead: useMutation({ mutationFn: notificationsAPI.markRead, onSuccess: refresh }),
    markUnread: useMutation({ mutationFn: notificationsAPI.markUnread, onSuccess: refresh }),
    markAllRead: useMutation({ mutationFn: notificationsAPI.markAllRead, onSuccess: refresh }),
    remove: useMutation({ mutationFn: notificationsAPI.remove, onSuccess: refresh }),
  };
}
