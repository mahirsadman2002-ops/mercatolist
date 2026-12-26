"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import { signIn, signOut, useSession } from "next-auth/react";
import {
  User,
  Lock,
  Trash2,
  Instagram,
  Linkedin,
  Globe,
  Phone,
  AlertTriangle,
  Camera,
  X,
  Plus,
  BadgeCheck,
  Shield,
  Info,
  Star,
  Eye,
  Save,
  Building2,
  Briefcase,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CategoryMultiCombobox } from "@/components/ui/category-combobox";
import { toast } from "sonner";
import { BOROUGHS } from "@/lib/constants";
import {
  prepareImageForUpload,
  looksLikeImage,
  ImagePrepError,
} from "@/lib/image-client";

interface LicenseData {
  id: string;
  name: string;
  issuingAuthority: string | null;
  licenseNumber: string | null;
  expirationDate: string | null;
  documentUrl: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
  createdAt: string;
}

interface ProfileData {
  id: string;
  email: string;
  name: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  phone: string | null;
  role: string;
  ownedBusiness: string | null;
  buyBox: {
    categories?: string[];
    boroughs?: string[];
    priceMin?: number | null;
    priceMax?: number | null;
    revenueMin?: number | null;
    revenueMax?: number | null;
  } | null;
  brokerageName: string | null;
  brokerageWebsite: string | null;
  brokeragePhone: string | null;
  instagramUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  hasPassword: boolean;
  hasLicenses?: boolean;
  licenses?: LicenseData[];
}

interface OwnedBusinessData {
  name: string;
  address: string;
  employees: string;
  revenue: string;
  yearsInOperation: string;
}

const LICENSE_OPTIONS = [
  "NY Real Estate Broker License",
  "NY Real Estate Salesperson License",
  "Certified Business Intermediary",
  "Certified Business Appraiser",
  "Merger & Acquisition Master Intermediary",
  "Other",
];

function parseOwnedBusiness(raw: string | null): {
  owns: boolean;
  data: OwnedBusinessData;
} {
  const empty = {
    name: "",
    address: "",
    employees: "",
    revenue: "",
    yearsInOperation: "",
  };
  if (!raw) return { owns: false, data: empty };
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "object" && parsed.name) {
      return {
        owns: true,
        data: {
          name: parsed.name || "",
          address: parsed.address || "",
          employees: parsed.employees?.toString() || "",
          revenue: parsed.revenue?.toString() || "",
          yearsInOperation: parsed.yearsInOperation?.toString() || "",
        },
      };
    }
  } catch {
    if (raw.trim()) {
      return {
        owns: true,
        data: { ...empty, name: raw },
      };
    }
  }
  return { owns: false, data: empty };
}

function serializeOwnedBusiness(
  owns: boolean,
  data: OwnedBusinessData,
): string | null {
  if (!owns || !data.name.trim()) return null;
  return JSON.stringify({
    name: data.name.trim(),
    address: data.address.trim() || undefined,
    employees: data.employees ? parseInt(data.employees) : undefined,
    revenue: data.revenue ? parseFloat(data.revenue) : undefined,
    yearsInOperation: data.yearsInOperation
      ? parseInt(data.yearsInOperation)
      : undefined,
  });
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);

  // Form state
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Business ownership (non-broker only)
  const [ownsBusiness, setOwnsBusiness] = useState(false);
  const [businessData, setBusinessData] = useState<OwnedBusinessData>({
    name: "",
    address: "",
    employees: "",
    revenue: "",
    yearsInOperation: "",
  });

  // Buy box (non-broker only)
  const [buyBoxCategories, setBuyBoxCategories] = useState<string[]>([]);
  const [buyBoxBoroughs, setBuyBoxBoroughs] = useState<string[]>([]);
  const [buyBoxPriceMin, setBuyBoxPriceMin] = useState("");
  const [buyBoxPriceMax, setBuyBoxPriceMax] = useState("");
  const [buyBoxRevenueMin, setBuyBoxRevenueMin] = useState("");
  const [buyBoxRevenueMax, setBuyBoxRevenueMax] = useState("");

  // Broker-only fields
  const [brokerageName, setBrokerageName] = useState("");
  const [brokerageWebsite, setBrokerageWebsite] = useState("");
  const [brokeragePhone, setBrokeragePhone] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [twitterUrl, setTwitterUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [tiktokUrl, setTiktokUrl] = useState("");

  // Licenses (broker only)
  const [hasLicenses, setHasLicenses] = useState(false);
  const [licenses, setLicenses] = useState<LicenseData[]>([]);
  const [showAddLicense, setShowAddLicense] = useState(false);
  const [newLicenseName, setNewLicenseName] = useState("");
  const [newLicenseCustomName, setNewLicenseCustomName] = useState("");
  const [newLicenseNumber, setNewLicenseNumber] = useState("");
  const [addingLicense, setAddingLicense] = useState(false);

  // Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Delete
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Request review
  const [reviewLinkDialog, setReviewLinkDialog] = useState(false);
  const [reviewEmail, setReviewEmail] = useState("");
  const [sendingReview, setSendingReview] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/user/profile");
      const json = await res.json();
      if (json.success) {
        const data = json.data as ProfileData;
        setProfile(data);
        setDisplayName(data.displayName || "");
        setPhone(data.phone || "");
        setBio(data.bio || "");
        setAvatarUrl(data.avatarUrl || "");
        setAvatarPreview(data.avatarUrl || "");

        const { owns, data: bData } = parseOwnedBusiness(data.ownedBusiness);
        setOwnsBusiness(owns);
        setBusinessData(bData);

        setBuyBoxCategories(data.buyBox?.categories || []);
        setBuyBoxBoroughs(data.buyBox?.boroughs || []);
        setBuyBoxPriceMin(data.buyBox?.priceMin?.toString() || "");
        setBuyBoxPriceMax(data.buyBox?.priceMax?.toString() || "");
        setBuyBoxRevenueMin(data.buyBox?.revenueMin?.toString() || "");
        setBuyBoxRevenueMax(data.buyBox?.revenueMax?.toString() || "");
        setBrokerageName(data.brokerageName || "");
        setBrokerageWebsite(data.brokerageWebsite || "");
        setBrokeragePhone(data.brokeragePhone || "");
        setInstagramUrl(data.instagramUrl || "");
        setLinkedinUrl(data.linkedinUrl || "");
        setTwitterUrl(data.twitterUrl || "");
        setFacebookUrl(data.facebookUrl || "");
        setTiktokUrl(data.tiktokUrl || "");

        setHasLicenses(data.hasLicenses || false);
        setLicenses(data.licenses || []);
      }
    } catch {
      toast.error("Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Snapshot of current form values used for dirty detection.
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        displayName,
        phone,
        bio,
        avatarUrl,
        ownsBusiness,
        businessData,
        buyBoxCategories,
        buyBoxBoroughs,
        buyBoxPriceMin,
        buyBoxPriceMax,
        buyBoxRevenueMin,
        buyBoxRevenueMax,
        brokerageName,
        brokerageWebsite,
        brokeragePhone,
        instagramUrl,
        linkedinUrl,
        twitterUrl,
        facebookUrl,
        tiktokUrl,
        hasLicenses,
      }),
    [
      displayName,
      phone,
      bio,
      avatarUrl,
      ownsBusiness,
      businessData,
      buyBoxCategories,
      buyBoxBoroughs,
      buyBoxPriceMin,
      buyBoxPriceMax,
      buyBoxRevenueMin,
      buyBoxRevenueMax,
      brokerageName,
      brokerageWebsite,
      brokeragePhone,
      instagramUrl,
      linkedinUrl,
      twitterUrl,
      facebookUrl,
      tiktokUrl,
      hasLicenses,
    ],
  );

  // Snapshot of the loaded profile in the same shape, for comparison.
  const loadedSnapshot = useMemo(() => {
    if (!profile) return "";
    const { owns, data: bData } = parseOwnedBusiness(profile.ownedBusiness);
    return JSON.stringify({
      displayName: profile.displayName || "",
      phone: profile.phone || "",
      bio: profile.bio || "",
      avatarUrl: profile.avatarUrl || "",
      ownsBusiness: owns,
      businessData: bData,
      buyBoxCategories: profile.buyBox?.categories || [],
      buyBoxBoroughs: profile.buyBox?.boroughs || [],
      buyBoxPriceMin: profile.buyBox?.priceMin?.toString() || "",
      buyBoxPriceMax: profile.buyBox?.priceMax?.toString() || "",
      buyBoxRevenueMin: profile.buyBox?.revenueMin?.toString() || "",
      buyBoxRevenueMax: profile.buyBox?.revenueMax?.toString() || "",
      brokerageName: profile.brokerageName || "",
      brokerageWebsite: profile.brokerageWebsite || "",
      brokeragePhone: profile.brokeragePhone || "",
      instagramUrl: profile.instagramUrl || "",
      linkedinUrl: profile.linkedinUrl || "",
      twitterUrl: profile.twitterUrl || "",
      facebookUrl: profile.facebookUrl || "",
      tiktokUrl: profile.tiktokUrl || "",
      hasLicenses: profile.hasLicenses || false,
    });
  }, [profile]);

  const isDirty = !loading && loadedSnapshot !== currentSnapshot;

  async function handleAvatarUpload(file: File) {
    setUploadingAvatar(true);
    try {
      const presignRes = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileType: file.type, folder: "avatars", fileSize: file.size }),
      });
      const presignJson = await presignRes.json();

      if (!presignJson.success) {
        // Never fall back to saving the image itself (a data: URL) in the
        // profile: it bloats every response that includes the avatar.
        toast.error(presignJson.error || "Couldn't upload the photo. Please try again.");
        return;
      }

      const { url, key } = presignJson.data;
      const put = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) throw new Error("upload failed");

      const bucketUrl = url.split("?")[0];
      const originalUrl = bucketUrl.includes(key)
        ? bucketUrl
        : `${new URL(url).origin}/${key}`;

      // Best-effort: swap in a small 200px WebP variant (avatars only ever
      // render small). Falls back to the original if resizing fails.
      let finalUrl = originalUrl;
      try {
        const vRes = await fetch("/api/upload/variants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, kind: "avatar" }),
        });
        const vJson = await vRes.json().catch(() => null);
        if (vRes.ok && vJson?.success && vJson.data?.avatarUrl) {
          finalUrl = vJson.data.avatarUrl;
        }
      } catch {
        // keep originalUrl
      }

      setAvatarUrl(finalUrl);
      setAvatarPreview(finalUrl);
      toast.success("Photo uploaded");
    } catch {
      toast.error("Couldn't upload the photo. Please try again.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!looksLikeImage(file)) {
      toast.error("Please select an image file");
      return;
    }
    setUploadingAvatar(true);
    try {
      // Converts HEIC and other odd formats to JPEG, compresses if over 5MB.
      const prepared = await prepareImageForUpload(file, 5 * 1024 * 1024);
      await handleAvatarUpload(prepared);
    } catch (err) {
      toast.error(
        err instanceof ImagePrepError ? err.message : "Couldn't process image",
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  function handleRemoveAvatar() {
    setAvatarUrl("");
    setAvatarPreview("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSave() {
    setSaving(true);
    try {
      const buyBox =
        buyBoxCategories.length > 0 ||
        buyBoxBoroughs.length > 0 ||
        buyBoxPriceMin ||
        buyBoxPriceMax
          ? {
              categories: buyBoxCategories,
              boroughs: buyBoxBoroughs,
              priceMin: buyBoxPriceMin ? parseFloat(buyBoxPriceMin) : null,
              priceMax: buyBoxPriceMax ? parseFloat(buyBoxPriceMax) : null,
              revenueMin: buyBoxRevenueMin
                ? parseFloat(buyBoxRevenueMin)
                : null,
              revenueMax: buyBoxRevenueMax
                ? parseFloat(buyBoxRevenueMax)
                : null,
            }
          : null;

      const ownedBusiness = serializeOwnedBusiness(ownsBusiness, businessData);

      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName || null,
          phone: phone || null,
          bio: bio || null,
          avatarUrl: avatarUrl || null,
          ownedBusiness,
          buyBox,
          brokerageName: brokerageName || null,
          brokerageWebsite: brokerageWebsite || null,
          brokeragePhone: brokeragePhone || null,
          instagramUrl: instagramUrl || null,
          linkedinUrl: linkedinUrl || null,
          twitterUrl: twitterUrl || null,
          facebookUrl: facebookUrl || null,
          tiktokUrl: tiktokUrl || null,
          hasLicenses,
        }),
      });

      if (res.ok) {
        toast.success("Settings saved");
        await fetchProfile();
      } else {
        const json = await res.json();
        toast.error(json.error || "Failed to save");
      }
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddLicense() {
    const name =
      newLicenseName === "Other" ? newLicenseCustomName : newLicenseName;
    if (!name.trim()) {
      toast.error("License name is required");
      return;
    }
    setAddingLicense(true);
    try {
      const res = await fetch("/api/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          licenseNumber: newLicenseNumber.trim() || null,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setLicenses((prev) => [json.data, ...prev]);
        setNewLicenseName("");
        setNewLicenseCustomName("");
        setNewLicenseNumber("");
        setShowAddLicense(false);
        setHasLicenses(true);
        toast.success("License added");
      } else {
        toast.error(json.error || "Failed to add license");
      }
    } catch {
      toast.error("Failed to add license");
    } finally {
      setAddingLicense(false);
    }
  }

  async function handleDeleteLicense(id: string) {
    try {
      const res = await fetch(`/api/licenses/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        setLicenses((prev) => prev.filter((l) => l.id !== id));
        if (licenses.length <= 1) setHasLicenses(false);
        toast.success("License removed");
      } else {
        toast.error(json.error || "Failed to remove license");
      }
    } catch {
      toast.error("Failed to remove license");
    }
  }

  async function handlePasswordChange() {
    setChangingPassword(true);
    try {
      const res = await fetch("/api/user/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        // Changing the password signs out every existing session, including
        // this one — sign straight back in with the new password so the user
        // stays where they are.
        if (session?.user?.email) {
          await signIn("credentials", {
            email: session.user.email,
            password: newPassword,
            redirect: false,
          });
        }
        toast.success("Password updated");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        toast.error(json.error || "Failed to change password");
      }
    } catch {
      toast.error("Failed to change password");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      const res = await fetch("/api/user", { method: "DELETE" });
      if (res.ok) {
        toast.success("Account deleted");
        signOut({ callbackUrl: "/" });
      } else {
        toast.error("Failed to delete account");
      }
    } catch {
      toast.error("Failed to delete account");
    } finally {
      setDeleting(false);
    }
  }

  async function handleRequestReview() {
    setSendingReview(true);
    try {
      const res = await fetch(`/api/advisors/${profile?.id}/review-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientEmail: reviewEmail || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        if (reviewEmail) {
          toast.success("Review request sent");
        } else {
          toast.success("Review link copied to clipboard");
          navigator.clipboard.writeText(json.data?.reviewUrl || "");
        }
        setReviewLinkDialog(false);
        setReviewEmail("");
      } else {
        toast.error(json.error || "Failed to create review request");
      }
    } catch {
      toast.error("Failed to create review request");
    } finally {
      setSendingReview(false);
    }
  }

  const passwordStrength = (() => {
    if (!newPassword) return { level: 0, label: "" };
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (newPassword.length >= 12) score++;
    if (/[A-Z]/.test(newPassword)) score++;
    if (/[0-9]/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword)) score++;
    if (score <= 2) return { level: 1, label: "Weak", color: "bg-red-500" };
    if (score <= 3) return { level: 2, label: "Fair", color: "bg-amber-500" };
    if (score <= 4)
      return { level: 3, label: "Good", color: "bg-emerald-500" };
    return { level: 4, label: "Strong", color: "bg-emerald-600" };
  })();

  if (loading) {
    return (
      <div className="max-w-3xl space-y-6">
        <h1 className="text-3xl font-bold">Settings</h1>
        <div className="space-y-4">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-lg border bg-muted"
            />
          ))}
        </div>
      </div>
    );
  }

  const isBroker = profile?.role === "BROKER";
  const publicProfileUrl =
    profile?.id
      ? isBroker
        ? `/advisors/${profile.id}`
        : `/profile/${profile.id}`
      : null;

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your account, profile, and preferences.
          </p>
        </div>
        {publicProfileUrl && (
          <Button asChild variant="outline">
            <Link href={publicProfileUrl}>
              <Eye className="mr-2 h-4 w-4" />
              View Public Profile
            </Link>
          </Button>
        )}
      </div>

      {/* Profile Photo & Basics */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profile Basics
          </CardTitle>
          <CardDescription>
            Your photo, name, and contact info as shown on your public profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center gap-3 pb-2">
            <div className="relative">
              <Avatar className="h-20 w-20">
                <AvatarImage src={avatarPreview || undefined} />
                <AvatarFallback className="text-2xl">
                  {(profile?.name || "U").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {uploadingAvatar && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.heic,.heif"
                aria-label="Upload profile photo"
                onChange={handleFileSelect}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
              >
                <Camera className="mr-2 h-4 w-4" />
                {uploadingAvatar ? "Uploading..." : "Upload Photo"}
              </Button>
              {avatarPreview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveAvatar}
                >
                  <X className="mr-1 h-4 w-4" />
                  Remove
                </Button>
              )}
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="settings-display-name">Display Name</Label>
            <Input id="settings-display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={profile?.name || "Your display name"}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="settings-email">Email</Label>
            <Input id="settings-email" value={profile?.email || ""} disabled />
            <p className="text-xs text-muted-foreground">
              Email cannot be changed.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="settings-phone">Phone</Label>
            <Input id="settings-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(555) 123-4567"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="settings-bio">Bio ({bio.length}/1000)</Label>
            <Textarea id="settings-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 1000))}
              placeholder="Tell us about yourself..."
              rows={4}
            />
          </div>
        </CardContent>
      </Card>

      {/* Brokerage / Company info — broker only */}
      {isBroker && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Briefcase className="h-5 w-5" />
              Brokerage
            </CardTitle>
            <CardDescription>
              Your firm and contact details shown on your advisor profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-company-name" className="flex items-center gap-2">
                <Building2 className="h-4 w-4" />
                Company Name
              </Label>
              <Input id="settings-company-name"
                value={brokerageName}
                onChange={(e) => setBrokerageName(e.target.value)}
                placeholder="Your Company LLC"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-company-website" className="flex items-center gap-2">
                <Globe className="h-4 w-4" />
                Company Website
              </Label>
              <Input id="settings-company-website"
                value={brokerageWebsite}
                onChange={(e) => setBrokerageWebsite(e.target.value)}
                placeholder="https://yourcompany.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-company-phone" className="flex items-center gap-2">
                <Phone className="h-4 w-4" />
                Company Phone
              </Label>
              <Input id="settings-company-phone"
                value={brokeragePhone}
                onChange={(e) => setBrokeragePhone(e.target.value)}
                placeholder="(555) 123-4567"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Social Links — broker only */}
      {isBroker && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Share2 className="h-5 w-5" />
              Social Links
            </CardTitle>
            <CardDescription>
              Links must point to the matching platform&apos;s domain.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-instagram" className="flex items-center gap-2">
                <Instagram className="h-4 w-4" />
                Instagram
              </Label>
              <Input id="settings-instagram"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://instagram.com/yourhandle"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-linkedin" className="flex items-center gap-2">
                <Linkedin className="h-4 w-4" />
                LinkedIn
              </Label>
              <Input id="settings-linkedin"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/yourprofile"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="settings-twitter-x">Twitter / X</Label>
                <Input id="settings-twitter-x"
                  value={twitterUrl}
                  onChange={(e) => setTwitterUrl(e.target.value)}
                  placeholder="https://x.com/you"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-facebook">Facebook</Label>
                <Input id="settings-facebook"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  placeholder="https://facebook.com/you"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-tiktok">TikTok</Label>
                <Input id="settings-tiktok"
                  value={tiktokUrl}
                  onChange={(e) => setTiktokUrl(e.target.value)}
                  placeholder="https://tiktok.com/@you"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Licenses & Certifications — broker only */}
      {isBroker && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Licenses &amp; Certifications
            </CardTitle>
            <CardDescription>
              Professional licenses build trust with clients.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Do you have professional licenses?</Label>
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant={hasLicenses ? "default" : "outline"}
                  size="sm"
                  onClick={() => setHasLicenses(true)}
                >
                  Yes
                </Button>
                <Button
                  type="button"
                  variant={
                    !hasLicenses && licenses.length === 0 ? "default" : "outline"
                  }
                  size="sm"
                  onClick={() => {
                    if (licenses.length === 0) {
                      setHasLicenses(false);
                    } else {
                      toast.error(
                        "Remove existing licenses first before selecting No",
                      );
                    }
                  }}
                >
                  No
                </Button>
              </div>
            </div>

            {hasLicenses || licenses.length > 0 ? (
              <div className="space-y-3">
                {licenses.map((license) => (
                  <div
                    key={license.id}
                    className="flex items-center justify-between rounded-md border p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{license.name}</p>
                        {license.isVerified && (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                            <BadgeCheck className="h-3 w-3" />
                            Verified
                          </span>
                        )}
                      </div>
                      {license.licenseNumber && (
                        <p className="text-xs text-muted-foreground">
                          #{license.licenseNumber}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="Remove license"
                      onClick={() => handleDeleteLicense(license.id)}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}

                {showAddLicense ? (
                  <div className="rounded-md border p-4 space-y-3">
                    <div className="space-y-2">
                      <Label htmlFor="settings-license-name">License Name</Label>
                      <Select
                        value={newLicenseName}
                        onValueChange={setNewLicenseName}
                      >
                        <SelectTrigger id="settings-license-name">
                          <SelectValue placeholder="Select a license type..." />
                        </SelectTrigger>
                        <SelectContent>
                          {LICENSE_OPTIONS.map((opt) => (
                            <SelectItem key={opt} value={opt}>
                              {opt}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {newLicenseName === "Other" && (
                      <div className="space-y-2">
                        <Label htmlFor="settings-license-name-specify">License Name (specify)</Label>
                        <Input id="settings-license-name-specify"
                          value={newLicenseCustomName}
                          onChange={(e) =>
                            setNewLicenseCustomName(e.target.value)
                          }
                          placeholder="Enter license name"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="settings-license-number">License Number (optional)</Label>
                      <Input id="settings-license-number"
                        value={newLicenseNumber}
                        onChange={(e) => setNewLicenseNumber(e.target.value)}
                        placeholder="e.g. 10401234567"
                      />
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddLicense}
                        disabled={
                          addingLicense ||
                          !newLicenseName ||
                          (newLicenseName === "Other" &&
                            !newLicenseCustomName.trim())
                        }
                      >
                        {addingLicense ? "Adding..." : "Add"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setShowAddLicense(false);
                          setNewLicenseName("");
                          setNewLicenseCustomName("");
                          setNewLicenseNumber("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAddLicense(true)}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add License
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No licenses added. You can change this anytime.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Request a Review — standalone broker card */}
      {isBroker && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-5 w-5" />
              Request a Review
            </CardTitle>
            <CardDescription>
              Generate a review link to send to a past client, or copy the link
              to share manually.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => setReviewLinkDialog(true)}>
              <Star className="mr-2 h-4 w-4" />
              Request a Review
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Business Ownership — non-broker only */}
      {!isBroker && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Business Ownership
            </CardTitle>
            <CardDescription>Do you currently own a business?</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-3">
              <Button
                type="button"
                variant={ownsBusiness ? "default" : "outline"}
                size="sm"
                onClick={() => setOwnsBusiness(true)}
              >
                Yes
              </Button>
              <Button
                type="button"
                variant={!ownsBusiness ? "default" : "outline"}
                size="sm"
                onClick={() => setOwnsBusiness(false)}
              >
                No
              </Button>
            </div>

            {ownsBusiness && (
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="settings-business-name">
                    Business Name <span className="text-destructive">*</span>
                  </Label>
                  <Input id="settings-business-name"
                    value={businessData.name}
                    onChange={(e) =>
                      setBusinessData((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="e.g. Joe's Pizza"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-business-address">Business Address</Label>
                  <Input id="settings-business-address"
                    value={businessData.address}
                    onChange={(e) =>
                      setBusinessData((prev) => ({
                        ...prev,
                        address: e.target.value,
                      }))
                    }
                    placeholder="e.g. 123 Main St, Brooklyn, NY"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="settings-number-of-employees">Number of Employees</Label>
                    <Input id="settings-number-of-employees"
                      type="number"
                      min="0"
                      value={businessData.employees}
                      onChange={(e) =>
                        setBusinessData((prev) => ({
                          ...prev,
                          employees: e.target.value,
                        }))
                      }
                      placeholder="e.g. 10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="settings-annual-revenue">Annual Revenue ($)</Label>
                    <Input id="settings-annual-revenue"
                      type="number"
                      min="0"
                      value={businessData.revenue}
                      onChange={(e) =>
                        setBusinessData((prev) => ({
                          ...prev,
                          revenue: e.target.value,
                        }))
                      }
                      placeholder="e.g. 500000"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="settings-years-in-operation">Years in Operation</Label>
                    <Input id="settings-years-in-operation"
                      type="number"
                      min="0"
                      value={businessData.yearsInOperation}
                      onChange={(e) =>
                        setBusinessData((prev) => ({
                          ...prev,
                          yearsInOperation: e.target.value,
                        }))
                      }
                      placeholder="e.g. 5"
                    />
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Buy Box — non-broker only */}
      {!isBroker && (
        <Card>
          <CardHeader>
            <CardTitle>Buy Box Preferences</CardTitle>
            <CardDescription>
              Set your preferred business criteria for recommendations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Preferred Categories</Label>
              <CategoryMultiCombobox
                values={buyBoxCategories}
                onValuesChange={setBuyBoxCategories}
                placeholder="Search categories..."
              />
            </div>

            <div className="space-y-2">
              <Label>Preferred Boroughs</Label>
              <div className="flex flex-wrap gap-3">
                {BOROUGHS.map((b) => (
                  <label
                    key={b.value}
                    className="flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <Checkbox
                      checked={buyBoxBoroughs.includes(b.value)}
                      onCheckedChange={(checked) => {
                        setBuyBoxBoroughs((prev) =>
                          checked
                            ? [...prev, b.value]
                            : prev.filter((v) => v !== b.value),
                        );
                      }}
                    />
                    {b.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="settings-min-price">Min Price</Label>
                <Input id="settings-min-price"
                  type="number"
                  value={buyBoxPriceMin}
                  onChange={(e) => setBuyBoxPriceMin(e.target.value)}
                  placeholder="e.g. 100000"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-max-price">Max Price</Label>
                <Input id="settings-max-price"
                  type="number"
                  value={buyBoxPriceMax}
                  onChange={(e) => setBuyBoxPriceMax(e.target.value)}
                  placeholder="e.g. 500000"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="settings-min-revenue">Min Revenue</Label>
                <Input id="settings-min-revenue"
                  type="number"
                  value={buyBoxRevenueMin}
                  onChange={(e) => setBuyBoxRevenueMin(e.target.value)}
                  placeholder="e.g. 200000"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-max-revenue">Max Revenue</Label>
                <Input id="settings-max-revenue"
                  type="number"
                  value={buyBoxRevenueMax}
                  onChange={(e) => setBuyBoxRevenueMax(e.target.value)}
                  placeholder="e.g. 1000000"
                />
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/50">
              <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-600 dark:text-blue-400" />
              <p className="text-sm text-blue-700 dark:text-blue-300">
                Your preferences help us recommend relevant listings. We&apos;ll
                notify you when new listings match your criteria.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bottom save button */}
      <Button
        onClick={handleSave}
        disabled={saving || !isDirty}
        className="w-full"
      >
        {saving ? "Saving..." : isDirty ? "Save Changes" : "All Changes Saved"}
      </Button>

      <Separator />

      {/* Password */}
      {profile?.hasPassword && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" />
              Change Password
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-current-password">Current Password</Label>
              <Input id="settings-current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-new-password">New Password</Label>
              <Input id="settings-new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              {newPassword && (
                <div className="space-y-1">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                          i <= passwordStrength.level
                            ? passwordStrength.color
                            : "bg-muted"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {passwordStrength.label}
                  </p>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-confirm-new-password">Confirm New Password</Label>
              <Input id="settings-confirm-new-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              {confirmPassword && confirmPassword !== newPassword && (
                <p className="text-xs text-destructive">
                  Passwords don&apos;t match
                </p>
              )}
            </div>
            <Button
              onClick={handlePasswordChange}
              disabled={
                changingPassword ||
                !currentPassword ||
                !newPassword ||
                newPassword !== confirmPassword
              }
              variant="outline"
            >
              {changingPassword ? "Changing..." : "Change Password"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Danger Zone */}
      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            Permanently delete your account and all associated data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setDeleteDialog(true)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Delete Account
          </Button>
        </CardContent>
      </Card>

      {/* Sticky save indicator (right side) */}
      {isDirty && (
        <div className="fixed right-6 top-1/2 -translate-y-1/2 z-50 hidden md:block">
          <div className="flex flex-col items-end gap-2 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
            <p className="text-xs font-medium text-muted-foreground">
              Unsaved changes
            </p>
            <Button onClick={handleSave} disabled={saving} size="sm">
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      )}

      {/* Mobile sticky save bar */}
      {isDirty && (
        <div className="fixed bottom-16 left-0 right-0 z-50 border-t bg-background/95 p-3 shadow-lg backdrop-blur md:hidden">
          <Button
            onClick={handleSave}
            disabled={saving}
            className="w-full"
            size="lg"
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialog} onOpenChange={setDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Account</DialogTitle>
            <DialogDescription>
              This will permanently delete your account, all listings,
              inquiries, and data. This action cannot be undone. Type{" "}
              <strong>DELETE</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Type DELETE to confirm account deletion"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder='Type "DELETE" to confirm'
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialog(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={deleteConfirm !== "DELETE" || deleting}
            >
              {deleting ? "Deleting..." : "Delete My Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request Review Dialog */}
      <Dialog open={reviewLinkDialog} onOpenChange={setReviewLinkDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request a Review</DialogTitle>
            <DialogDescription>
              Generate a review link. Optionally send it to a client via email.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="settings-client-email">Client Email (optional)</Label>
              <Input id="settings-client-email"
                type="email"
                value={reviewEmail}
                onChange={(e) => setReviewEmail(e.target.value)}
                placeholder="client@example.com"
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to just generate a link you can share manually.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReviewLinkDialog(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleRequestReview} disabled={sendingReview}>
              {sendingReview
                ? "Generating..."
                : reviewEmail
                  ? "Send Review Request"
                  : "Generate Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
