import {
  createItemSchema,
  FAULT_TYPE_INFO,
  FAULT_TYPES,
  guessFaultType,
  type CatalogItem,
  type FaultType,
  type ItemKind,
  type OverbookedSlot,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { inventoryAPI } from "@/features/inventory/api";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";

const NONE = "none";

type Form = {
  name: string;
  category: string;
  location: string;
  parentId: string;
  description: string;
  image: string;
  quantity: string;
  unitsOutOfService: string;
  bookable: boolean;
  pricePerHour: string;
  reportable: boolean;
  kind: ItemKind;
  seats: string;
  floor: string;
  equipmentType: FaultType;
};

const formOf = (item?: CatalogItem): Form => ({
  name: item?.name ?? "",
  category: item?.category ?? "",
  location: item?.location ?? "",
  parentId: item?.parentId ?? NONE,
  description: item?.description ?? "",
  image: item?.image ?? "",
  quantity: String(item?.quantity ?? 1),
  unitsOutOfService: String(item?.unitsOutOfService ?? 0),
  bookable: item?.bookable ?? false,
  pricePerHour: item?.pricePerHour != null ? String(item.pricePerHour) : "",
  reportable: item?.reportable ?? true,
  kind: item?.kind ?? "equipment",
  seats: item?.seats != null ? String(item.seats) : "",
  floor: item?.floor != null ? String(item.floor) : "",
  equipmentType: item?.equipmentType ?? "OTHER",
});

const Field = ({
  label,
  error,
  children,
  hint,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <div>
    <Label>{label}</Label>
    <div className="mt-1.5">{children}</div>
    {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
  </div>
);

export function ItemFormDialog({
  item,
  allItems,
  onDone,
}: {
  item?: CatalogItem;
  allItems: CatalogItem[];
  onDone: (overbooked: OverbookedSlot[], item: CatalogItem) => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>(() => formOf(item));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  // A new item's type follows its name and category until the admin picks one.
  const [typeChosen, setTypeChosen] = useState(Boolean(item));
  const categories = useQuery({ queryKey: ["inventory", "categories"], queryFn: inventoryAPI.categories });
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (!typeChosen && (key === "name" || key === "category"))
        next.equipmentType = guessFaultType(next.name, next.category);
      return next;
    });

  const save = useMutation({
    mutationFn: async (payload: ReturnType<typeof createItemSchema.parse>) =>
      item ? inventoryAPI.update(item.id, payload) : { ...(await inventoryAPI.create(payload)), overbookedSlots: [] },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
      toast({ title: item ? "Item updated" : "Item added" });
      onDone(data.overbookedSlots, data.item);
    },
    onError: (error) => toast({ title: "Could not save", description: errorMessage(error), variant: "destructive" }),
  });

  const submit = () => {
    const parsed = createItemSchema.safeParse({
      ...form,
      parentId: form.parentId === NONE ? null : form.parentId,
      pricePerHour: form.pricePerHour === "" ? null : form.pricePerHour,
      seats: form.kind === "room" && form.seats !== "" ? Number(form.seats) : null,
      floor: form.kind === "room" && form.floor !== "" ? Number(form.floor) : null,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    save.mutate(parsed.data);
  };

  const uploadImage = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      set("image", (await uploadsAPI.uploadImage(file)).url);
    } catch (error) {
      toast({ title: "Could not upload", description: errorMessage(error), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  // An item cannot sit inside itself.
  const parents = allItems.filter((candidate) => candidate.id !== item?.id && candidate.status === "active");

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{item ? `Edit ${item.name}` : "Add an item"}</DialogTitle>
        <DialogDescription>
          Anything members can book or report: machines, rooms, computers, furniture, facilities.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label>This is</Label>
          <div className="mt-1.5 flex gap-1 rounded-xl bg-muted p-1">
            {(
              [
                ["equipment", "Equipment, a machine or a thing"],
                ["room", "A room or space"],
              ] as const
            ).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                onClick={() => set("kind", kind)}
                aria-pressed={form.kind === kind}
                className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${form.kind === kind ? "bg-card shadow-sm" : "text-muted-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <Field label="Name *" error={errors.name}>
          <Input
            value={form.name}
            maxLength={120}
            onChange={(e) => set("name", e.target.value)}
            placeholder="e.g. Laptop (Dell Latitude)"
          />
        </Field>
        <Field label="Category *" error={errors.category} hint="Pick one in use or type a new one">
          <Input
            list="item-categories"
            value={form.category}
            maxLength={60}
            onChange={(e) => set("category", e.target.value)}
            placeholder="e.g. Computers"
          />
          <datalist id="item-categories">
            {categories.data?.categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Location" error={errors.location}>
          <Input
            value={form.location}
            maxLength={120}
            onChange={(e) => set("location", e.target.value)}
            placeholder="e.g. Fabrication lab"
          />
        </Field>
        <Field label="Sits inside" hint="e.g. a projector inside a seminar room">
          <Select value={form.parentId} onValueChange={(v) => set("parentId", v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Nothing (stands alone)</SelectItem>
              {parents.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {form.kind === "room" ? (
          <>
            <Field label="Seats *" error={errors.seats} hint="How many people it holds">
              <Input type="number" min={1} value={form.seats} onChange={(e) => set("seats", e.target.value)} />
            </Field>
            <Field label="Floor" error={errors.floor} hint="0 = ground floor (moves prefer the same floor)">
              <Input type="number" value={form.floor} onChange={(e) => set("floor", e.target.value)} />
            </Field>
          </>
        ) : (
          <Field
            label="What kind of thing is it?"
            hint="Sets the kind of fault when it's reported, and what a room offers when it sits inside one"
          >
            <Select
              value={form.equipmentType}
              onValueChange={(v) => {
                setTypeChosen(true);
                set("equipmentType", v as FaultType);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FAULT_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {FAULT_TYPE_INFO[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field label="Quantity *" error={errors.quantity} hint="How many units exist">
          <Input type="number" min={0} value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />
        </Field>
        <Field label="Out of service" error={errors.unitsOutOfService} hint="Units broken or under repair right now">
          <Input
            type="number"
            min={0}
            value={form.unitsOutOfService}
            onChange={(e) => set("unitsOutOfService", e.target.value)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description" error={errors.description}>
            <Textarea value={form.description} maxLength={2000} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border p-3 sm:col-span-2">
          <div>
            <p className="font-medium text-foreground">Bookable</p>
            <p className="text-xs text-muted-foreground">Members can book it by the hour</p>
          </div>
          <Switch checked={form.bookable} onCheckedChange={(v) => set("bookable", v)} aria-label="Bookable" />
        </div>
        {form.bookable && (
          <Field
            label="Price per hour (₹) *"
            error={errors.pricePerHour}
            hint="Whole rupees; 0 for free. The CMRIT discount is set in Settings."
          >
            <Input
              type="number"
              min={0}
              value={form.pricePerHour}
              onChange={(e) => set("pricePerHour", e.target.value)}
            />
          </Field>
        )}
        <div
          className={`flex items-center justify-between rounded-xl border border-border p-3 ${form.bookable ? "" : "sm:col-span-2"}`}
        >
          <div>
            <p className="font-medium text-foreground">Can be reported</p>
            <p className="text-xs text-muted-foreground">Shown in “Report an issue”</p>
          </div>
          <Switch
            checked={form.reportable}
            onCheckedChange={(v) => set("reportable", v)}
            aria-label="Can be reported"
          />
        </div>
        <div className="sm:col-span-2">
          <Label>Photo</Label>
          <div className="mt-1.5 flex items-center gap-3">
            {form.image ? (
              <div className="relative h-20 w-28 overflow-hidden rounded-lg border border-border">
                <img src={form.image} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => set("image", "")}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
                  aria-label="Remove photo"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              <label className="flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:border-primary/50">
                {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
                {uploading ? "Uploading" : "Add photo"}
                <input type="file" accept="image/*" hidden onChange={(e) => uploadImage(e.target.files?.[0])} />
              </label>
            )}
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button disabled={save.isPending || uploading} onClick={submit}>
          {save.isPending ? "Saving..." : item ? "Save changes" : "Add item"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
