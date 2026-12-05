import React, { useMemo, useState } from 'react';
import {
  Archive,
  Bell,
  Building2,
  CheckCheck,
  Clock,
  Copy,
  Mail,
  MailOpen,
  Reply,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type { ContactEnquiry, ContactEnquiryStatus } from '../types/eduquizz.ts';
import {
  deleteContactEnquiryForAdmin,
  markAllContactEnquiriesReadForAdmin,
  updateContactEnquiryForAdmin,
} from '../lib/firestoreService.ts';
import { Button, Card, EmptyState, StatMetric } from './ui/DesignSystem.tsx';

function formatEnquiryTime(iso?: string): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSafeMailtoHref(email: string, fullName: string): string | null {
  const clean = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return null;
  const subject = encodeURIComponent(`Re: Gadsa Systems / EduQuiz Enquiry — ${fullName}`);
  return `mailto:${clean}?subject=${subject}`;
}

const STATUS_META: Record<
  ContactEnquiryStatus,
  { label: string; badgeClass: string }
> = {
  unread: {
    label: 'New / Unread',
    badgeClass:
      'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5] dark:bg-[#450A0A] dark:text-[#FECACA] dark:border-[#991B1B]',
  },
  read: {
    label: 'Read',
    badgeClass:
      'bg-[#E0F2FE] text-[#075985] border-[#7DD3FC] dark:bg-[#0C2B42] dark:text-[#BAE6FD] dark:border-[#1E5680]',
  },
  replied: {
    label: 'Replied',
    badgeClass:
      'bg-[#DCFCE7] text-[#166534] border-[#86EFAC] dark:bg-[#0D3326] dark:text-[#BBF7D0] dark:border-[#1C6B4E]',
  },
  archived: {
    label: 'Archived',
    badgeClass:
      'bg-[#F3EFFB] text-[#52496B] border-[#DED7EC] dark:bg-[#241D3A] dark:text-[#B4ABC9] dark:border-[#3A3059]',
  },
};

export function AdminNotificationsPanel({
  enquiries,
  unreadCount,
  onEnquiriesChanged,
  onNotify,
}: {
  enquiries: ContactEnquiry[];
  unreadCount: number;
  onEnquiriesChanged: (next: ContactEnquiry[], nextUnreadCount: number) => void;
  onNotify: (tone: 'info' | 'success' | 'error', message: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | ContactEnquiryStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(() => enquiries[0]?.id || null);
  const [notesDraftMap, setNotesDraftMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const counts = useMemo(() => {
    let unread = 0;
    let read = 0;
    let replied = 0;
    let archived = 0;
    for (const item of enquiries) {
      if (item.status === 'unread') unread += 1;
      else if (item.status === 'read') read += 1;
      else if (item.status === 'replied') replied += 1;
      else if (item.status === 'archived') archived += 1;
    }
    return { unread, read, replied, archived };
  }, [enquiries]);

  const filteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.school.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q)
      );
    });
  }, [enquiries, statusFilter, searchQuery]);

  const selectedEnquiry = useMemo(() => {
    if (selectedId) {
      const match = enquiries.find((e) => e.id === selectedId);
      if (match) return match;
    }
    return filteredEnquiries[0] || null;
  }, [enquiries, filteredEnquiries, selectedId]);

  const activeNoteValue = selectedEnquiry
    ? notesDraftMap[selectedEnquiry.id] ?? selectedEnquiry.adminNotes ?? ''
    : '';

  const applyUpdatedEnquiry = (updated: ContactEnquiry, nextUnread: number) => {
    const nextList = enquiries.map((item) => (item.id === updated.id ? updated : item));
    onEnquiriesChanged(nextList, nextUnread);
  };

  const handleSelectEnquiry = async (item: ContactEnquiry) => {
    setSelectedId(item.id);
    if (item.status === 'unread') {
      try {
        const res = await updateContactEnquiryForAdmin(item.id, { status: 'read' });
        if (res.enquiry) {
          applyUpdatedEnquiry(res.enquiry, res.unreadCount);
        }
      } catch {
        // Non-blocking auto-read
      }
    }
  };

  const handleStatusChange = async (item: ContactEnquiry, status: ContactEnquiryStatus) => {
    setBusyId(item.id);
    try {
      const res = await updateContactEnquiryForAdmin(item.id, { status });
      if (res.enquiry) {
        applyUpdatedEnquiry(res.enquiry, res.unreadCount);
      }
      onNotify('success', `Enquiry from ${item.fullName} marked as ${STATUS_META[status].label.toLowerCase()}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update enquiry status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNotes = async (item: ContactEnquiry) => {
    const notes = notesDraftMap[item.id] ?? item.adminNotes ?? '';
    setBusyId(item.id);
    try {
      const res = await updateContactEnquiryForAdmin(item.id, { adminNotes: notes });
      if (res.enquiry) {
        applyUpdatedEnquiry(res.enquiry, res.unreadCount);
      }
      onNotify('success', `Saved internal follow-up notes for ${item.fullName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save follow-up notes.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await markAllContactEnquiriesReadForAdmin();
      const now = new Date().toISOString();
      const nextList = enquiries.map((item) =>
        item.status === 'unread' ? { ...item, status: 'read' as const, readAt: item.readAt || now } : item
      );
      onEnquiriesChanged(nextList, res.unreadCount);
      onNotify('success', `Marked ${res.updatedCount} unread enquiry notification(s) as read.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to mark enquiries as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (item: ContactEnquiry) => {
    setBusyId(item.id);
    try {
      const res = await deleteContactEnquiryForAdmin(item.id);
      const nextList = enquiries.filter((e) => e.id !== item.id);
      onEnquiriesChanged(nextList, res.unreadCount);
      if (selectedId === item.id) {
        setSelectedId(nextList[0]?.id || null);
      }
      onNotify('info', `Removed enquiry from ${item.fullName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete enquiry.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      onNotify('info', `Copied ${email} to clipboard.`);
    } catch {
      onNotify('error', 'Unable to copy email address.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMetric
          label="Total Enquiries"
          value={enquiries.length}
          subtext="From Contact Gadsa Systems"
          accent="violet"
        />
        <StatMetric
          label="Unread Notifications"
          value={unreadCount}
          subtext={unreadCount > 0 ? 'Requires Superadmin attention' : 'All caught up'}
          accent="pink"
        />
        <StatMetric
          label="Replied"
          value={counts.replied}
          subtext="Responded to institutions"
          accent="emerald"
        />
        <StatMetric
          label="Archived"
          value={counts.archived}
          subtext="Closed / filed enquiries"
          accent="amber"
        />
      </div>

      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
              Gadsa Systems Superadmin Notifications & Enquiries
            </h2>
            <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] mt-0.5">
              All messages and school inquiries submitted via the Contact Gadsa Systems modal arrive here in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <Button
                size="sm"
                tint="mint"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
              >
                <CheckCheck className="w-4 h-4" />
                {markingAll ? 'Updating...' : `Mark All Read (${unreadCount})`}
              </Button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `All (${enquiries.length})` },
                { key: 'unread', label: `Unread (${counts.unread})` },
                { key: 'read', label: `Read (${counts.read})` },
                { key: 'replied', label: `Replied (${counts.replied})` },
                { key: 'archived', label: `Archived (${counts.archived})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  statusFilter === opt.key
                    ? 'bg-[#6D28D9] text-white border-[#6D28D9]'
                    : 'bg-[#FAF8FF] dark:bg-[#1E1736] text-[#463D5E] dark:text-[#CFC7E6] border-[#DED7EC] dark:border-[#342B4F] hover:bg-[#F3EEFF] dark:hover:bg-[#2A2147]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[#7C7196] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sender, email, school..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-xs text-[#171226] dark:text-white"
            />
          </div>
        </div>

        {filteredEnquiries.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title={enquiries.length === 0 ? 'No enquiries received yet' : 'No matching enquiries'}
              description={
                enquiries.length === 0
                  ? 'When schools, teachers, or partners submit the Contact Gadsa Systems form, their inquiries will appear here as Superadmin notifications.'
                  : 'Try clearing your search or selecting a different status filter.'
              }
            />
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left List */}
            <div className="lg:col-span-5 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {filteredEnquiries.map((item) => {
                const isSelected = selectedEnquiry?.id === item.id;
                const isUnread = item.status === 'unread';
                const statusInfo = STATUS_META[item.status];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleSelectEnquiry(item)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#F3EEFF] dark:bg-[#261B47] border-[#7C3AED] dark:border-[#A855F7] shadow-xs'
                        : isUnread
                          ? 'bg-[#FFF5F5] dark:bg-[#281326] border-[#FCA5A5] dark:border-[#7F1D1D] hover:border-[#7C3AED]'
                          : 'bg-[#FAF9FC] dark:bg-[#130F21] border-[#E8E2F4] dark:border-[#2C2447] hover:border-[#A78BFA]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        {isUnread && (
                          <span
                            className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shrink-0"
                            aria-label="Unread enquiry"
                          />
                        )}
                        <p
                          className={`text-sm truncate ${
                            isUnread
                              ? 'font-bold text-[#171226] dark:text-white'
                              : 'font-semibold text-[#2E2547] dark:text-[#E7E1F5]'
                          }`}
                        >
                          {item.fullName}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-lg border shrink-0 ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-[#6D28D9] dark:text-[#C084FC] truncate">
                      {item.email}
                    </p>
                    {item.school && (
                      <p className="mt-0.5 text-xs text-[#5C5375] dark:text-[#A99FC4] truncate flex items-center gap-1">
                        <Building2 className="w-3 h-3 shrink-0" />
                        {item.school}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-[#463D5E] dark:text-[#CFC7E6] line-clamp-2">
                      {item.message}
                    </p>
                    <p className="mt-2 text-[11px] text-[#7C7196] dark:text-[#8E84A8] flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      {formatEnquiryTime(item.createdAt)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Right Detail / Action Pane */}
            <div className="lg:col-span-7">
              {selectedEnquiry ? (
                <div className="rounded-2xl border border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#120E20] p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E8E2F4] dark:border-[#2A2340]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                          {selectedEnquiry.fullName}
                        </h3>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-lg border ${
                            STATUS_META[selectedEnquiry.status].badgeClass
                          }`}
                        >
                          {STATUS_META[selectedEnquiry.status].label}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#6D28D9] dark:text-[#C084FC]">
                          <Mail className="w-3.5 h-3.5" />
                          {selectedEnquiry.email}
                        </span>
                        {selectedEnquiry.school && (
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5" />
                            {selectedEnquiry.school}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {formatEnquiryTime(selectedEnquiry.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const mailtoHref = getSafeMailtoHref(
                          selectedEnquiry.email,
                          selectedEnquiry.fullName
                        );
                        return mailtoHref ? (
                          <a
                            href={mailtoHref}
                            onClick={() => {
                              if (selectedEnquiry.status !== 'replied') {
                                void handleStatusChange(selectedEnquiry, 'replied');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-semibold transition-colors"
                          >
                            <Reply className="w-3.5 h-3.5" />
                            Reply via Email
                          </a>
                        ) : null;
                      })()}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyEmail(selectedEnquiry.email)}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Email
                      </Button>
                    </div>
                  </div>

                  {/* Message Content */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#6B6285] dark:text-[#988EB5] mb-2">
                      Enquiry Message
                    </p>
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#19132E] border border-[#E8E2F4] dark:border-[#2C2447] text-sm text-[#171226] dark:text-[#F5F3FA] whitespace-pre-wrap leading-relaxed">
                      {selectedEnquiry.message}
                    </div>
                  </div>

                  {/* Status Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedEnquiry.status !== 'unread' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === selectedEnquiry.id}
                        onClick={() => void handleStatusChange(selectedEnquiry, 'unread')}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Mark Unread
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === selectedEnquiry.id}
                        onClick={() => void handleStatusChange(selectedEnquiry, 'read')}
                      >
                        <MailOpen className="w-3.5 h-3.5" />
                        Mark Read
                      </Button>
                    )}

                    {selectedEnquiry.status !== 'replied' && (
                      <Button
                        type="button"
                        size="sm"
                        tint="mint"
                        disabled={busyId === selectedEnquiry.id}
                        onClick={() => void handleStatusChange(selectedEnquiry, 'replied')}
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark Replied
                      </Button>
                    )}

                    {selectedEnquiry.status !== 'archived' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === selectedEnquiry.id}
                        onClick={() => void handleStatusChange(selectedEnquiry, 'archived')}
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      tint="rose"
                      disabled={busyId === selectedEnquiry.id}
                      onClick={() => void handleDelete(selectedEnquiry)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </Button>
                  </div>

                  {/* Superadmin Follow-Up Notes */}
                  <div className="pt-4 border-t border-[#E8E2F4] dark:border-[#2A2340] space-y-2.5">
                    <label className="block text-xs font-semibold text-[#463D5E] dark:text-[#CFC7E6]">
                      Superadmin Internal Follow-Up Notes
                    </label>
                    <textarea
                      rows={3}
                      maxLength={1500}
                      value={activeNoteValue}
                      onChange={(e) =>
                        setNotesDraftMap((prev) => ({
                          ...prev,
                          [selectedEnquiry.id]: e.target.value,
                        }))
                      }
                      placeholder="Record onboarding status, call notes, or follow-up actions for Gadsa Systems..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#19132E] border border-[#DED7EC] dark:border-[#342B4F] text-sm text-[#171226] dark:text-white"
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === selectedEnquiry.id}
                        onClick={() => void handleSaveNotes(selectedEnquiry)}
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Note
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
