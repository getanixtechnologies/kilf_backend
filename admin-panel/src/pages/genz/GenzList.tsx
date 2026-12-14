import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Download, GraduationCap, MessageCircle } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/common/EmptyState';
import { DataPanel } from '@/components/common/DataPanel';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterSelect, SearchInput } from '@/components/common/ListControls';
import { useListParams } from '@/hooks/useListParams';
import { getApiErrorMessage } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { formatIndianPhone, nameInitials } from '@/services/earlyBird.service';
import { BookingStatus } from '@/types';
import {
  GENZ_CATEGORIES,
  exportGenzCsv,
  genzCategoryLabel,
  listGenz,
  listGenzPasses,
} from '@/services/genz.service';

const FILTER_KEYS = ['search', 'pass', 'category', 'status'] as const;
const VISIBLE_CATEGORIES = 2;

const STATUSES: { value: BookingStatus; label: string }[] = [
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'PENDING_PAYMENT', label: 'Pending payment' },
  { value: 'PAYMENT_REVIEW', label: 'Payment review' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REFUNDED', label: 'Refunded' },
];

export default function GenzListPage() {
  const navigate = useNavigate();
  const { page, get, setFilter, setPage, hasFilters, clearFilters } = useListParams(FILTER_KEYS);
  const [exporting, setExporting] = useState(false);

  const filters = {
    search: get('search') || undefined,
    ticketId: get('pass') || undefined,
    category: get('category') || undefined,
    status: (get('status') as BookingStatus) || undefined,
  };

  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ['genz', page, filters],
    queryFn: () => listGenz({ page, limit: 20, ...filters }),
    placeholderData: keepPreviousData,
  });
  const { data: passes } = useQuery({ queryKey: ['genz-passes'], queryFn: listGenzPasses });

  async function handleExport() {
    setExporting(true);
    try {
      await exportGenzCsv(filters);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to export registrations'));
    } finally {
      setExporting(false);
    }
  }

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div>
      <PageHeader
        title="GenZ Registrations"
        description={
          data
            ? `${data.pagination.total} registrations from the GenZ page. Add registration types under Tickets with "GenZ registration type" on.`
            : 'Registrations from the GenZ page'
        }
        actions={
          <Button variant="outline" onClick={handleExport} loading={exporting}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />

      <DataPanel
        filters={
          <>
            <SearchInput
              value={get('search')}
              onChange={(v) => setFilter('search', v)}
              placeholder="Search name, number, email, college, booking"
            />
            <FilterSelect
              value={get('pass')}
              onChange={(v) => setFilter('pass', v)}
              allLabel="All types"
              className="sm:w-44"
              options={(passes ?? []).map((p) => ({ value: p.id, label: p.name }))}
            />
            <FilterSelect
              value={get('category')}
              onChange={(v) => setFilter('category', v)}
              allLabel="All categories"
              className="sm:w-56"
              options={GENZ_CATEGORIES}
            />
            <FilterSelect
              value={get('status')}
              onChange={(v) => setFilter('status', v)}
              allLabel="All statuses"
              className="sm:w-44"
              options={STATUSES}
            />
          </>
        }
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        isEmpty={data?.data.length === 0}
        isStale={isPlaceholderData}
        hasFilters={hasFilters}
        onClearFilters={clearFilters}
        pagination={data?.pagination}
        onPageChange={setPage}
        empty={
          <EmptyState
            icon={GraduationCap}
            title="No GenZ registrations yet"
            description="Sign-ups from the GenZ page will appear here."
          />
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>WhatsApp</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="hidden md:table-cell">Categories</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Registered</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.data.map((r) => (
              <TableRow
                key={r.id}
                className="cursor-pointer"
                onClick={() => navigate(`/bookings/${r.booking.id}`)}
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                      {nameInitials(r.fullName)}
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/bookings/${r.booking.id}`}
                        onClick={stop}
                        className="block truncate font-medium hover:text-primary hover:underline"
                      >
                        {r.fullName}
                      </Link>
                      <p className="truncate text-xs text-foreground" title={`${r.course} · ${r.college}`}>
                        {r.course} · {r.college}
                      </p>
                      <p className="truncate text-xs text-foreground">{r.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <a
                    href={`https://wa.me/91${r.phone}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={stop}
                    title="Open in WhatsApp"
                    className="inline-flex items-center gap-1.5 tabular-nums hover:text-primary hover:underline"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-success" />
                    {formatIndianPhone(r.phone)}
                  </a>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <p className="font-medium">{r.ticket.name}</p>
                  <p className="text-xs text-foreground">
                    {Number(r.booking.totalAmount) === 0 ? 'Free' : formatCurrency(r.booking.totalAmount)}
                  </p>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <div
                    className="flex max-w-[17rem] flex-wrap items-center gap-1"
                    title={r.categories.map(genzCategoryLabel).join(', ')}
                  >
                    {r.categories.slice(0, VISIBLE_CATEGORIES).map((c) => (
                      <Badge key={c} variant="outline" className="max-w-[9rem] truncate border-primary/40 font-normal text-primary">
                        {genzCategoryLabel(c)}
                      </Badge>
                    ))}
                    {r.categories.length > VISIBLE_CATEGORIES && (
                      <span className="text-xs font-medium text-foreground">
                        +{r.categories.length - VISIBLE_CATEGORIES} more
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={r.booking.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-foreground" title={formatDate(r.createdAt, true)}>
                  {formatDate(r.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DataPanel>
    </div>
  );
}
