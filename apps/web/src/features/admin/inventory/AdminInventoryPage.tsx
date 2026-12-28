import {
  describeBookingTime,
  makerspaceDateKey,
  makerspaceTime,
  type CatalogItem,
  type OverbookedSlot,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Archive, MoreHorizontal, Package, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { inventoryAPI } from "@/features/inventory/api";
import { errorMessage, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ItemFormDialog } from "./ItemFormDialog";

type View = "all" | "bookable" | "report-only" | "archived";
const VIEWS: Array<{ id: View; label: string }> = [
  { id: "all", label: "All active" },
  { id: "bookable", label: "Bookable" },
  { id: "report-only", label: "Report only" },
  { id: "archived", label: "Archived" },
];

type DialogState =
  | { kind: "form"; item?: CatalogItem }
  | { kind: "stock"; item: CatalogItem }
  | { kind: "overbooked"; item: CatalogItem; slots: OverbookedSlot[] }
  | null;

function AddStockDialog({ item, onDone }: { item: CatalogItem; onDone: (slots: OverbookedSlot[]) => void }) {
  const queryClient = useQueryClient();
  const [count, setCount] = useState("1");
  const amount = Number(count);
  const valid =
    Number.isInteger(amount) &&
    amount !== 0 &&
    item.quantity + amount >= item.unitsOutOfService &&
    item.quantity + amount >= 0;
  const save = useMutation({
    mutationFn: () => inventoryAPI.update(item.id, { quantity: item.quantity + amount }),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
      toast({ title: `${item.name}: ${data.item.quantity} units now` });
      onDone(data.overbookedSlots);
    },
    onError: (error) => toast({ title: "Could not update", description: errorMessage(error), variant: "destructive" }),
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Change stock: {item.name}</DialogTitle>
        <DialogDescription>Currently {item.quantity} units. Use a negative number to remove units.</DialogDescription>
      </DialogHeader>
      <div>
        <Label htmlFor="count">Units to add</Label>
        <Input id="count" type="number" className="mt-1.5" value={count} onChange={(e) => setCount(e.target.value)} />
        {valid && <p className="mt-1 text-sm text-muted-foreground">New quantity: {item.quantity + amount}</p>}
      </div>
      <DialogFooter>
        <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving..." : "Update stock"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function OverbookedDialog({
  item,
  slots,
  onClose,
}: {
  item: CatalogItem;
  slots: OverbookedSlot[];
  onClose: () => void;
}) {
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <AlertTriangle className="text-amber-600" /> Some bookings no longer fit
        </DialogTitle>
        <DialogDescription>
          {item.name} now has {slots[0]?.capacity ?? 0} bookable unit(s), but these upcoming slots hold more bookings.
          Nobody new can book them; decide what to do with the existing bookings.
        </DialogDescription>
      </DialogHeader>
      <ul className="max-h-60 space-y-2 overflow-y-auto text-sm">
        {slots.map((slot) => {
          const start = new Date(slot.startsAt);
          const time = makerspaceTime(start);
          return (
            <li key={slot.startsAt} className="rounded-lg border border-border p-2.5">
              {describeBookingTime(makerspaceDateKey(start), [
                { start: time, end: makerspaceTime(new Date(start.getTime() + 3_600_000)) },
              ])}
              : <span className="font-medium">{slot.booked} booked</span> for {slot.capacity} unit(s)
            </li>
          );
        })}
      </ul>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Later
        </Button>
        <Button asChild>
          <Link
            to={`/admin/bookings?item=${item.id}&from=${makerspaceDateKey(new Date(slots[0]?.startsAt ?? Date.now()))}&to=${makerspaceDateKey(new Date(slots[slots.length - 1]?.startsAt ?? Date.now()))}`}
          >
            Review bookings
          </Link>
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export default function AdminInventoryPage() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);
  const items = useQuery({
    queryKey: ["inventory", "admin", "all"],
    queryFn: () => inventoryAPI.list({ includeArchived: true }),
  });
  const all = useMemo(() => items.data?.items ?? [], [items.data]);

  const visible = all.filter((item) => {
    if (view === "archived" ? item.status !== "archived" : item.status !== "active") return false;
    if (view === "bookable" && !item.bookable) return false;
    if (view === "report-only" && item.bookable) return false;
    const q = search.trim().toLowerCase();
    return (
      !q || [item.name, item.category, item.location, item.parentName ?? ""].some((t) => t.toLowerCase().includes(q))
    );
  });

  const afterSave = (item: CatalogItem, slots: OverbookedSlot[]) =>
    setDialog(slots.length > 0 ? { kind: "overbooked", item, slots } : null);

  const setStatus = useMutation({
    mutationFn: ({ item, status }: { item: CatalogItem; status: "active" | "archived" }) =>
      inventoryAPI.update(item.id, { status }),
    onSuccess: (data, { status }) => {
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
      toast({ title: status === "archived" ? `${data.item.name} archived` : `${data.item.name} restored` });
      afterSave(data.item, data.overbookedSlots);
    },
    onError: (error) => toast({ title: "Could not update", description: errorMessage(error), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: (item: CatalogItem) => inventoryAPI.remove(item.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
      toast({ title: "Item deleted" });
    },
    onError: (error) => toast({ title: "Could not delete", description: errorMessage(error), variant: "destructive" }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <Package /> Inventory
          </h1>
          <p className="text-sm text-muted-foreground">
            Everything here appears in booking (if bookable) and in “Report an issue” (if reportable).
          </p>
        </div>
        <Button className="gap-1.5" onClick={() => setDialog({ kind: "form" })}>
          <Plus size={16} /> Add item
        </Button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setView(id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                view === id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/40",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative lg:w-80">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Name, category, location"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search inventory"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead>Booking</TableHead>
              <TableHead>Reporting</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Nothing here yet.
                </TableCell>
              </TableRow>
            ) : (
              visible.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="font-medium text-foreground">{item.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {[item.location, item.parentName && `inside ${item.parentName}`].filter(Boolean).join(" · ") ||
                        "—"}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{item.category}</TableCell>
                  <TableCell className="whitespace-nowrap text-right text-sm">
                    {item.quantity}
                    {item.unitsOutOfService > 0 && (
                      <div className="text-xs text-destructive">{item.unitsOutOfService} out of service</div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {item.bookable ? (
                      <span>{item.pricePerHour ? `${formatRupees(item.pricePerHour)}/h` : "Free"}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.reportable ? (
                      <Badge variant="outline">Reportable</Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Actions for ${item.name}`}>
                          <MoreHorizontal size={16} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setDialog({ kind: "form", item })}>
                          <Pencil size={14} className="mr-2" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setDialog({ kind: "stock", item })}>
                          <Plus size={14} className="mr-2" /> Change stock
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {item.status === "active" ? (
                          <DropdownMenuItem onClick={() => setStatus.mutate({ item, status: "archived" })}>
                            <Archive size={14} className="mr-2" /> Archive
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => setStatus.mutate({ item, status: "active" })}>
                            <RotateCcw size={14} className="mr-2" /> Restore
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() =>
                            window.confirm(`Delete ${item.name}? This cannot be undone.`) && remove.mutate(item)
                          }
                        >
                          <Trash2 size={14} className="mr-2" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        {dialog?.kind === "form" && (
          <ItemFormDialog
            key={dialog.item?.id ?? "new"}
            item={dialog.item}
            allItems={all}
            onDone={(slots, item) => afterSave(item, slots)}
          />
        )}
        {dialog?.kind === "stock" && (
          <AddStockDialog item={dialog.item} onDone={(slots) => afterSave(dialog.item, slots)} />
        )}
        {dialog?.kind === "overbooked" && (
          <OverbookedDialog item={dialog.item} slots={dialog.slots} onClose={() => setDialog(null)} />
        )}
      </Dialog>
    </div>
  );
}
