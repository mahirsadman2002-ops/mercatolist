"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { pickPhotoUrl } from "@/lib/listing-image";
import {
  Inbox,
  Send,
  Mail,
  MailOpen,
  MessageSquare,
  FileText,
  Clock,
  Loader2,
  ArrowLeft,
  User as UserIcon,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { notifyBadgeRefresh } from "@/lib/badge-events";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { MessageThread } from "@/components/forms/MessageThread";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface InquiryListing {
  id: string;
  title: string;
  slug: string;
  photos: {
    url: string;
    thumbUrl?: string | null;
    cardUrl?: string | null;
    fullUrl?: string | null;
  }[];
}

interface InquiryUser {
  id: string;
  name: string;
  displayName?: string | null;
  email: string;
  avatarUrl?: string | null;
}

interface InquiryMessage {
  id: string;
  content: string;
  createdAt: string;
}

type Direction = "sent" | "received";

interface Inquiry {
  id: string;
  type: "ANONYMOUS_FORM" | "MESSAGE_THREAD";
  direction: Direction;
  senderName?: string | null;
  senderEmail?: string | null;
  senderPhone?: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
  listing: InquiryListing;
  sender?: InquiryUser | null;
  receiver: InquiryUser;
  messages: InquiryMessage[];
  _count: { messages: number };
  unreadMessageCount: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const d = new Date(dateStr).getTime();
  const diff = now - d;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// ---------------------------------------------------------------------------
// InquiryRow — single item in the list
// ---------------------------------------------------------------------------

function InquiryRow({
  inquiry,
  isSelected,
  onClick,
}: {
  inquiry: Inquiry;
  isSelected: boolean;
  onClick: () => void;
}) {
  const isThread = inquiry.type === "MESSAGE_THREAD";
  const isUnread = !inquiry.isRead || inquiry.unreadMessageCount > 0;
  const isSent = inquiry.direction === "sent";
  const contactName =
    isSent
      ? inquiry.receiver.displayName || inquiry.receiver.name
      : inquiry.sender?.displayName ||
        inquiry.sender?.name ||
        inquiry.senderName ||
        "Anonymous";
  const firstPhoto = inquiry.listing.photos[0];
  const photoUrl = firstPhoto ? pickPhotoUrl(firstPhoto, "thumb") : undefined;
  const lastMessage =
    inquiry.messages[0]?.content || inquiry.message;
  const preview =
    lastMessage.length > 80 ? lastMessage.slice(0, 80) + "..." : lastMessage;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full text-left flex items-start gap-3 px-4 py-3 border-b transition-colors hover:bg-muted/50",
        isSelected && "bg-muted",
        isUnread && "bg-blue-50/50 dark:bg-blue-950/20"
      )}
    >
      {/* Avatar or listing photo */}
      <div className="relative shrink-0">
        {photoUrl ? (
          <div className="size-10 rounded-lg overflow-hidden bg-muted">
            <Image
              src={photoUrl}
              alt={inquiry.listing.title}
              width={40}
              height={40}
              className="size-full object-cover"
            />
          </div>
        ) : (
          <Avatar className="size-10">
            <AvatarFallback>{getInitials(contactName)}</AvatarFallback>
          </Avatar>
        )}
        {isUnread && (
          <div className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-blue-500" />
        )}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "flex items-center gap-1 text-sm truncate",
              isUnread ? "font-semibold" : "font-medium"
            )}
          >
            {isSent ? (
              <Send className="size-3 shrink-0 text-muted-foreground" />
            ) : (
              <Inbox className="size-3 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate">
              {isSent ? `To ${contactName}` : contactName}
            </span>
          </span>
          <span className="text-[10px] text-muted-foreground shrink-0">
            {timeAgo(inquiry.messages[0]?.createdAt || inquiry.createdAt)}
          </span>
        </div>
        <p className="text-xs text-muted-foreground truncate mt-0.5">
          {inquiry.listing.title}
        </p>
        <p
          className={cn(
            "text-xs mt-0.5 truncate",
            isUnread
              ? "text-foreground font-medium"
              : "text-muted-foreground"
          )}
        >
          {preview}
        </p>
      </div>

      {/* Badges */}
      <div className="flex flex-col items-end gap-1 shrink-0">
        <Badge
          variant={isThread ? "default" : "secondary"}
          className="text-[9px] px-1.5 py-0"
        >
          {isThread ? (
            <MessageSquare className="size-2.5 mr-0.5" />
          ) : (
            <FileText className="size-2.5 mr-0.5" />
          )}
          {isThread ? "Thread" : "Form"}
        </Badge>
        {isThread && inquiry._count.messages > 0 && (
          <span className="text-[10px] text-muted-foreground">
            {inquiry._count.messages} msg{inquiry._count.messages !== 1 ? "s" : ""}
          </span>
        )}
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// AnonymousInquiryDetail — for viewing ANONYMOUS_FORM inquiries
// ---------------------------------------------------------------------------

function AnonymousInquiryDetail({
  inquiry,
  onBack,
}: {
  inquiry: Inquiry;
  onBack: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden shrink-0"
            aria-label="Back to inquiries"
            onClick={onBack}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold truncate">
              Inquiry from {inquiry.senderName || "Anonymous"}
            </h3>
            <p className="text-xs text-muted-foreground truncate">
              Re: {inquiry.listing.title}
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto max-w-lg space-y-4">
          <div className="flex items-center gap-3">
            <Avatar className="size-10">
              <AvatarFallback>
                {getInitials(inquiry.senderName || "A")}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="text-sm font-semibold">
                {inquiry.senderName || "Anonymous"}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(inquiry.createdAt).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
            </div>
          </div>

          <div className="rounded-lg border p-4 space-y-3">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {inquiry.message}
            </p>

            <div className="border-t pt-3 space-y-1.5">
              {inquiry.senderEmail && (
                <div className="flex items-center gap-2 text-xs">
                  <Mail className="size-3.5 text-muted-foreground" />
                  <a
                    href={`mailto:${inquiry.senderEmail}`}
                    className="text-primary hover:underline"
                  >
                    {inquiry.senderEmail}
                  </a>
                </div>
              )}
              {inquiry.senderPhone && (
                <div className="flex items-center gap-2 text-xs">
                  <UserIcon className="size-3.5 text-muted-foreground" />
                  <a
                    href={`tel:${inquiry.senderPhone}`}
                    className="text-primary hover:underline"
                  >
                    {inquiry.senderPhone}
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="size-3.5" />
            <span>
              This is an anonymous inquiry. Reply via the sender&apos;s email above.
            </span>
          </div>

          <Link href={`/listings/${inquiry.listing.slug}`}>
            <Button variant="outline" size="sm" className="mt-2">
              View Listing
              <ChevronRight className="size-3.5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// InquiriesPage
// ---------------------------------------------------------------------------

export default function InquiriesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[400px] items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <InquiriesPageContent />
    </Suspense>
  );
}

type InquiryFilter = "all" | "received" | "sent";

function InquiriesPageContent() {
  const searchParams = useSearchParams();
  // Back-compat: an old ?tab=sent|received link maps onto the new filter.
  const initialFilter = ((): InquiryFilter => {
    const t = searchParams.get("tab");
    return t === "sent" || t === "received" ? t : "all";
  })();
  const [filter, setFilter] = useState<InquiryFilter>(initialFilter);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch the full inbox (both directions) once; filtering is client-side so
  // switching tabs is instant and doesn't refetch.
  const fetchInquiries = useCallback(async () => {
    try {
      const res = await fetch(`/api/inquiries?tab=all`);
      if (!res.ok) throw new Error("Failed to fetch");
      const json = await res.json();
      if (json.success) {
        setInquiries(json.data);
      }
    } catch {
      toast.error("Failed to load inquiries");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    setSelectedId(null);
    fetchInquiries();
  }, [fetchInquiries]);

  // Poll for updates every 30s
  useEffect(() => {
    // Background tabs don't poll; they catch up when shown again.
    const tick = () => {
      if (document.visibilityState === "visible") fetchInquiries();
    };
    const interval = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [fetchInquiries]);

  // Mark selected inquiry as read
  const handleSelect = useCallback(
    async (id: string) => {
      setSelectedId(id);
      const inq = inquiries.find((i) => i.id === id);
      if (inq && (!inq.isRead || inq.unreadMessageCount > 0)) {
        try {
          await fetch(`/api/inquiries/${id}/read`, { method: "PUT" });
          setInquiries((prev) =>
            prev.map((i) =>
              i.id === id
                ? { ...i, isRead: true, unreadMessageCount: 0 }
                : i
            )
          );
          // Clear the red badge in the header + bottom nav immediately.
          notifyBadgeRefresh();
        } catch {
          // Silent
        }
      }
    },
    [inquiries]
  );

  // Counts per direction, and the visible (filtered) list.
  const receivedCount = inquiries.filter((i) => i.direction === "received").length;
  const sentCount = inquiries.filter((i) => i.direction === "sent").length;
  const visibleInquiries =
    filter === "all"
      ? inquiries
      : inquiries.filter((i) => i.direction === filter);
  const selectedInquiry = inquiries.find((i) => i.id === selectedId);
  // Unread badge tracks received inquiries (the ones that need a reply).
  const unreadCount = inquiries.filter(
    (i) => i.direction === "received" && (!i.isRead || i.unreadMessageCount > 0)
  ).length;

  const FILTERS: { key: InquiryFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: inquiries.length },
    { key: "received", label: "Received", count: receivedCount },
    { key: "sent", label: "Sent", count: sentCount },
  ];

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold">Inquiries</h1>
        <p className="text-sm text-muted-foreground">
          Manage your conversations and inquiries
        </p>
      </div>

      {/* Direction filter — one unified list, filterable by All / Received / Sent */}
      <div className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => {
              setFilter(f.key);
              // Clear selection if the chosen inquiry is no longer visible.
              if (
                f.key !== "all" &&
                selectedInquiry &&
                selectedInquiry.direction !== f.key
              ) {
                setSelectedId(null);
              }
            }}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              filter === f.key
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {f.key === "received" && <Inbox className="size-3.5" />}
            {f.key === "sent" && <Send className="size-3.5" />}
            {f.label}
            <span className="text-xs text-muted-foreground">{f.count}</span>
            {f.key === "received" && unreadCount > 0 && (
              <Badge
                variant="destructive"
                className="ml-0.5 h-5 min-w-[20px] justify-center px-1.5 text-[10px]"
              >
                {unreadCount}
              </Badge>
            )}
          </button>
        ))}
      </div>

      {/* Split Layout — fixed-height side-by-side on desktop; on mobile it
          flows to content (no giant empty box) and shows one pane at a time. */}
      <div className="flex flex-col lg:flex-row rounded-lg border bg-background lg:h-[calc(100vh-220px)] lg:min-h-[400px] lg:overflow-hidden">
        {/* Left: Inquiry list */}
        <div
          className={cn(
            "w-full lg:w-[380px] lg:border-r flex flex-col lg:shrink-0",
            selectedId ? "hidden lg:flex" : "flex"
          )}
        >
          {isLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : visibleInquiries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
              {filter === "sent" ? (
                <Send className="size-12 text-muted-foreground/40" />
              ) : (
                <MailOpen className="size-12 text-muted-foreground/40" />
              )}
              <p className="text-sm font-medium">
                {filter === "sent"
                  ? "No inquiries sent yet"
                  : filter === "received"
                    ? "No inquiries received yet"
                    : "No inquiries yet"}
              </p>
              <p className="text-xs text-muted-foreground">
                {filter === "sent"
                  ? "Inquiries and messages you send to listing owners will appear here."
                  : filter === "received"
                    ? "When buyers contact you about your listings, they'll appear here."
                    : "Your sent and received inquiries will all appear here."}
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {visibleInquiries.map((inq) => (
                <InquiryRow
                  key={inq.id}
                  inquiry={inq}
                  isSelected={selectedId === inq.id}
                  onClick={() => handleSelect(inq.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right: Conversation detail */}
        <div
          className={cn(
            // On mobile the pane needs its own height (container is auto there)
            // so the message thread can scroll; desktop fills the split.
            "flex-1 flex flex-col min-h-[70vh] lg:min-h-0",
            !selectedId ? "hidden lg:flex" : "flex"
          )}
        >
          {selectedInquiry ? (
            selectedInquiry.type === "MESSAGE_THREAD" ? (
              <div className="flex h-full flex-col">
                {/* Thread header */}
                <div className="border-b px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="lg:hidden shrink-0"
                      aria-label="Back to inquiries"
                      onClick={() => setSelectedId(null)}
                    >
                      <ArrowLeft className="size-4" />
                    </Button>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold truncate">
                        {selectedInquiry.direction === "sent"
                          ? selectedInquiry.receiver.displayName ||
                            selectedInquiry.receiver.name
                          : selectedInquiry.sender?.displayName ||
                            selectedInquiry.sender?.name ||
                            "Unknown"}
                      </h3>
                      <Link
                        href={`/listings/${selectedInquiry.listing.slug}`}
                        className="text-xs text-primary hover:underline truncate block"
                      >
                        {selectedInquiry.listing.title}
                      </Link>
                    </div>
                  </div>
                </div>
                {/* Thread messages */}
                <div className="flex-1 overflow-hidden">
                  <MessageThread inquiryId={selectedInquiry.id} />
                </div>
              </div>
            ) : (
              <AnonymousInquiryDetail
                inquiry={selectedInquiry}
                onBack={() => setSelectedId(null)}
              />
            )
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <MessageSquare className="size-12 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">
                Select a conversation to view
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
