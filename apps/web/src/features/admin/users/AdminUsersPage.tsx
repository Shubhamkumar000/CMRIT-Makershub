import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES, type AdminUsersQuery } from "@makershub/shared";
import { ArrowLeft, Search, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { adminUsersAPI, type AdminUser } from "./api";
import { accountTypeLabel, UserDetailsDialog } from "./UserDetailsDialog";
import { useDebouncedValue } from "./useDebouncedValue";

const ANY = "any";
type Filters = { accountType: string; verified: string; status: string; role: string };
const NO_FILTERS: Filters = { accountType: ANY, verified: ANY, status: ANY, role: ANY };

const detailsOf = (user: AdminUser) =>
  user.usn ?? (user.department ? `${user.department} · HOD ${user.hodName ?? ""}` : user.institution) ?? "—";

function FilterSelect({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  options: Array<[string, string]>;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full sm:w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{label}: all</SelectItem>
        {options.map(([optionValue, optionLabel]) => (
          <SelectItem key={optionValue} value={optionValue}>
            {optionLabel}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function AdminUsersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const requestId = useRef(0);

  const buildQuery = useCallback(
    (cursor?: string): AdminUsersQuery => {
      const query: Record<string, string | undefined> = { search: debouncedSearch || undefined, cursor };
      for (const [key, value] of Object.entries(filters)) if (value !== ANY) query[key] = value;
      return query as AdminUsersQuery;
    },
    [debouncedSearch, filters],
  );

  // Reload the first page whenever the search or filters change; ignore responses to older requests.
  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    adminUsersAPI
      .list(buildQuery())
      .then((page) => {
        if (id !== requestId.current) return;
        setUsers(page.users);
        setTotal(page.total);
        setNextCursor(page.nextCursor);
      })
      .catch((error: unknown) =>
        toast({ title: error instanceof Error ? error.message : "Could not load users", variant: "destructive" }),
      )
      .finally(() => id === requestId.current && setLoading(false));
  }, [buildQuery]);

  const loadMore = async () => {
    if (!nextCursor) return;
    setLoading(true);
    try {
      const page = await adminUsersAPI.list(buildQuery(nextCursor));
      setUsers((current) => [...current, ...page.users]);
      setNextCursor(page.nextCursor);
    } finally {
      setLoading(false);
    }
  };

  const setFilter = (key: keyof Filters) => (value: string) => setFilters((current) => ({ ...current, [key]: value }));

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-primary text-primary-foreground py-4">
        <div className="max-w-6xl mx-auto px-4 flex items-center gap-4">
          <button
            onClick={() => navigate("/admin/dashboard")}
            className="hover:opacity-80"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={22} />
          </button>
          <Users size={24} />
          <h1 className="text-xl font-bold">Users</h1>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
            <Input
              className="pl-9"
              placeholder="Search name, email, phone, USN, department, institution..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search users"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <FilterSelect
              label="Type"
              value={filters.accountType}
              onChange={setFilter("accountType")}
              options={ACCOUNT_TYPES.map((type) => [type, ACCOUNT_TYPE_LABELS[type]])}
            />
            <FilterSelect
              label="Email"
              value={filters.verified}
              onChange={setFilter("verified")}
              options={[
                ["true", "Verified"],
                ["false", "Not verified"],
              ]}
            />
            <FilterSelect
              label="Status"
              value={filters.status}
              onChange={setFilter("status")}
              options={[
                ["active", "Active"],
                ["blocked", "Blocked"],
              ]}
            />
            <FilterSelect
              label="Role"
              value={filters.role}
              onChange={setFilter("role")}
              options={[["msme", "MSME owner"]]}
            />
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          {loading && users.length === 0 ? "Loading..." : `Showing ${users.length} of ${total} users, newest first`}
        </p>

        <div className="bg-card rounded-xl border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id} className="cursor-pointer" onClick={() => setSelectedId(user.id)}>
                  <TableCell className="font-medium">
                    {user.name}
                    {user.roles.includes("msme") && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        MSME
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {user.email}
                    {!user.emailVerified && <span className="ml-1 text-xs text-amber-600">(unverified)</span>}
                  </TableCell>
                  <TableCell>{accountTypeLabel(user)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{detailsOf(user)}</TableCell>
                  <TableCell>
                    {user.status === "blocked" ? (
                      <Badge variant="destructive">Blocked</Badge>
                    ) : (
                      <Badge variant="secondary">Active</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {new Date(user.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                  </TableCell>
                </TableRow>
              ))}
              {!loading && users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    No users match.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {nextCursor && (
          <div className="flex justify-center">
            <Button variant="outline" onClick={loadMore} disabled={loading}>
              {loading ? "Loading..." : "Load more"}
            </Button>
          </div>
        )}
      </div>

      <UserDetailsDialog
        userId={selectedId}
        onClose={() => setSelectedId(null)}
        onChanged={(updated) => setUsers((current) => current.map((u) => (u.id === updated.id ? updated : u)))}
      />
    </div>
  );
}
