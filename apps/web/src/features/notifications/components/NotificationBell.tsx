import type { NotificationView } from "@makershub/shared";
import { Bell, CheckCheck, Circle, Loader2, MailOpen, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNotificationActions, useNotificationList, useUnreadCount } from "../hooks";

const badgeText = (count: number) => (count > 99 ? "99+" : String(count));

function NotificationRow({ notification, onOpen }: { notification: NotificationView; onOpen: () => void }) {
  const { markRead, markUnread, remove } = useNotificationActions();
  return (
    <li
      className={cn(
        "group relative flex gap-3 border-b border-border px-4 py-3 last:border-b-0 hover:bg-accent/60",
        !notification.read && "bg-primary/5",
      )}
    >
      <Circle
        size={8}
        className={cn("mt-1.5 shrink-0", notification.read ? "text-transparent" : "fill-primary text-primary")}
        aria-label={notification.read ? undefined : "Unread"}
      />
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className={cn("text-sm leading-snug text-foreground", !notification.read && "font-semibold")}>
          {notification.title}
        </p>
        {notification.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{notification.body}</p>}
        <p className="mt-1 text-[11px] text-muted-foreground">{timeAgo(notification.createdAt)}</p>
      </button>
      <div className="flex shrink-0 flex-col gap-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
        <button
          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
          title={notification.read ? "Mark as unread" : "Mark as read"}
          aria-label={notification.read ? "Mark as unread" : "Mark as read"}
          onClick={() => (notification.read ? markUnread : markRead).mutate(notification.id)}
        >
          {notification.read ? <Circle size={14} /> : <MailOpen size={14} />}
        </button>
        <button
          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive"
          title="Delete"
          aria-label="Delete notification"
          onClick={() => remove.mutate(notification.id)}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  );
}

// The bell in the navbar and dashboard headers: unread badge, recent notifications, mark all read.
export function NotificationBell({ className }: { className?: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount(Boolean(user));
  const list = useNotificationList(Boolean(user) && open);
  const { markRead, markAllRead } = useNotificationActions();

  if (!user) return null;
  const count = unread.data ?? 0;
  const notifications = list.data?.pages.flatMap((page) => page.notifications) ?? [];

  const openNotification = (notification: NotificationView) => {
    if (!notification.read) markRead.mutate(notification.id);
    setOpen(false);
    if (notification.link) navigate(notification.link);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn("relative shrink-0 rounded-full p-1.5 transition-colors hover:bg-black/5", className)}
          aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
        >
          <Bell size={20} />
          {count > 0 && (
            <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">
              {badgeText(count)}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="font-semibold text-foreground">Notifications</p>
            <p className="text-xs text-muted-foreground">{count > 0 ? `${count} unread` : "You're all caught up"}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs"
            disabled={count === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            <CheckCheck size={14} /> Mark all read
          </Button>
        </div>
        <ScrollArea className="max-h-[420px]">
          {list.isLoading ? (
            <div className="flex justify-center py-10 text-muted-foreground">
              <Loader2 className="animate-spin" size={20} />
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              <Bell className="mx-auto mb-2 opacity-30" size={28} />
              No notifications yet
            </div>
          ) : (
            <ul>
              {notifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onOpen={() => openNotification(notification)}
                />
              ))}
            </ul>
          )}
          {list.hasNextPage && (
            <div className="border-t border-border p-2 text-center">
              <Button variant="ghost" size="sm" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
                {list.isFetchingNextPage ? "Loading..." : "Show older"}
              </Button>
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
