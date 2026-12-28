import type { CatalogItem } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, HelpCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { inventoryAPI } from "@/features/inventory/api";
import { cn } from "@/lib/utils";

export const OTHER = "other";

// Searchable list of everything in the catalogue that can be reported, grouped by category, plus "something else".
// Reads the live catalogue, so anything the admin adds shows up here straight away.
export function ItemPicker({
  value,
  onChange,
  invalid,
}: {
  value: string | null;
  onChange: (value: string, item: CatalogItem | null) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const items = useQuery({
    queryKey: ["inventory", "reportable"],
    queryFn: () => inventoryAPI.list({ reportable: true }),
  });

  const groups = useMemo(() => {
    const byCategory = new Map<string, CatalogItem[]>();
    for (const item of items.data?.items ?? []) {
      byCategory.set(item.category, [...(byCategory.get(item.category) ?? []), item]);
    }
    return [...byCategory.entries()];
  }, [items.data]);

  const selected = items.data?.items.find((item) => item.id === value);
  const label =
    value === OTHER ? "Something else (not in the list)" : selected ? selected.name : "Choose what has the problem";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
            invalid && "border-destructive",
          )}
        >
          <span className="truncate">
            {label}
            {selected?.location ? <span className="text-muted-foreground"> · {selected.location}</span> : null}
          </span>
          <ChevronsUpDown size={16} className="shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search machines, rooms, furniture..." />
          <CommandList>
            <CommandEmpty>{items.isLoading ? "Loading..." : "Not found. Choose “Something else” below."}</CommandEmpty>
            {groups.map(([category, list]) => (
              <CommandGroup key={category} heading={category}>
                {list.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={`${item.name} ${item.location} ${category}`}
                    onSelect={() => {
                      onChange(item.id, item);
                      setOpen(false);
                    }}
                  >
                    <Check size={16} className={cn("mr-2", value === item.id ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{item.name}</span>
                    {item.location && (
                      <span className="ml-auto truncate pl-2 text-xs text-muted-foreground">{item.location}</span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            <CommandGroup heading="Not listed">
              <CommandItem
                value="something else other not listed"
                onSelect={() => {
                  onChange(OTHER, null);
                  setOpen(false);
                }}
              >
                <HelpCircle size={16} className="mr-2" /> Something else (not in the list)
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
