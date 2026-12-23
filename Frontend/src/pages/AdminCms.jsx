import React, { useEffect, useState, useCallback } from "react";
import {
  Image as ImageIcon,
  Sliders,
  Settings,
  Megaphone,
  LayoutTemplate,
  Upload,
  Trash2,
  Copy,
  Check,
  Plus,
  Edit3,
  AlertCircle,
  CheckCircle2,
  Eye,
  X,
  FileText,
  MessageSquare,
  HelpCircle,
  BookOpen,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import ActionMenu from "../components/admin/ActionMenu";
import api from "../services/api";

const MEDIA_FOLDERS = [
  "rg-biryani-king/banners",
  "rg-biryani-king/products",
  "rg-biryani-king/categories",
  "rg-biryani-king/outlets",
  "rg-biryani-king/offers",
  "rg-biryani-king/general",
];

const EMPTY_BANNER = {
  title: "",
  subtitle: "",
  badgeText: "100% Pure Vegetarian",
  buttonText: "Explore Menu",
  buttonLink: "/menu",
  desktopImage: "",
  desktopPublicId: "",
  mobileImage: "",
  mobilePublicId: "",
  sortOrder: 0,
  startsAt: "",
  expiresAt: "",
};

const AdminCms = ({ embedded = false, initialTab = "banners" }) => {
  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [banners, setBanners] = useState([]);
  const [editingBannerId, setEditingBannerId] = useState(null);
  const [media, setMedia] = useState([]);
  const [mediaFolder, setMediaFolder] = useState("rg-biryani-king/banners");
  const [mediaFilter, setMediaFilter] = useState("all");
  const [mediaSearch, setMediaSearch] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [sections, setSections] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [settings, setSettings] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [bannerForm, setBannerForm] = useState(EMPTY_BANNER);
  const [campForm, setCampForm] = useState({
    title: "",
    subtitle: "",
    couponCode: "",
    ctaLink: "/menu",
  });
  const [policyCatalog, setPolicyCatalog] = useState([]);
  const [policyDocs, setPolicyDocs] = useState([]);
  const [selectedPolicySlug, setSelectedPolicySlug] = useState("terms");
  const [policyDraft, setPolicyDraft] = useState({ title: "", content: "", changeNote: "" });
  const [inquiries, setInquiries] = useState([]);
  const [inquiryFilter, setInquiryFilter] = useState("ALL");
  const [faqDraft, setFaqDraft] = useState({ question: "", answer: "" });

  const loadTab = useCallback(
    async (t) => {
      try {
        if (t === "banners") {
          const { data } = await api.get("/api/cms/banners");
          setBanners(data.banners || []);
        } else if (t === "media") {
          const { data } = await api.get("/api/cms/media", {
            params: {
              folder: mediaFilter !== "all" ? mediaFilter : undefined,
              q: mediaSearch || undefined,
            },
          });
          setMedia(data.assets || []);
        } else if (t === "sections") {
          const { data } = await api.get("/api/cms/sections");
          setSections(data.sections || []);
        } else if (t === "campaigns") {
          const { data } = await api.get("/api/cms/campaigns");
          setCampaigns(data.campaigns || []);
        } else if (t === "settings" || t === "about" || t === "faqs") {
          const { data } = await api.get("/api/cms/settings");
          setSettings(data.settings);
        } else if (t === "policies") {
          const { data } = await api.get("/api/cms/policies-admin");
          setPolicyCatalog(data.catalog || []);
          setPolicyDocs(data.policies || []);
        } else if (t === "inquiries") {
          const { data } = await api.get("/api/cms/inquiries");
          setInquiries(data.inquiries || []);
        }
      } catch (err) {
        setNotice({ type: "error", text: err.userMessage || "Failed to load CMS data." });
      }
    },
    [mediaFilter, mediaSearch]
  );

  useEffect(() => {
    loadTab(tab);
  }, [tab, loadTab]);

  const uploadToCloudinary = async (file, folder) => {
    const fd = new FormData();
    fd.append("image", file);
    fd.append("folder", folder);
    const { data } = await api.post("/api/cms/media/upload", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data.asset;
  };

  const handleBannerFile = async (e, targetKey) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice({ type: "", text: "" });
    try {
      const asset = await uploadToCloudinary(file, "rg-biryani-king/banners");
      setBannerForm((prev) => ({
        ...prev,
        [targetKey]: asset.secureUrl,
        [targetKey === "desktopImage" ? "desktopPublicId" : "mobilePublicId"]: asset.publicId,
      }));
      setNotice({ type: "success", text: `Uploaded ${targetKey} to Cloudinary!` });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Upload failed." });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveBanner = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });
    try {
      if (editingBannerId) {
        await api.patch(`/api/cms/banners/${editingBannerId}`, bannerForm);
        setNotice({ type: "success", text: "Hero banner updated!" });
      } else {
        await api.post("/api/cms/banners", bannerForm);
        setNotice({ type: "success", text: "Hero banner published!" });
      }
      setEditingBannerId(null);
      setBannerForm(EMPTY_BANNER);
      loadTab("banners");
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not save banner." });
    }
  };

  const startEditBanner = (b) => {
    setEditingBannerId(b._id);
    setBannerForm({
      title: b.title || "",
      subtitle: b.subtitle || "",
      badgeText: b.badgeText || "100% Pure Vegetarian",
      buttonText: b.buttonText || "Explore Menu",
      buttonLink: b.buttonLink || "/menu",
      desktopImage: b.desktopImage || "",
      desktopPublicId: b.desktopPublicId || "",
      mobileImage: b.mobileImage || "",
      mobilePublicId: b.mobilePublicId || "",
      sortOrder: b.sortOrder ?? 0,
      startsAt: b.startsAt ? String(b.startsAt).slice(0, 10) : "",
      expiresAt: b.expiresAt ? String(b.expiresAt).slice(0, 10) : "",
    });
  };

  const handleMediaUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await uploadToCloudinary(file, mediaFolder);
      setNotice({ type: "success", text: "Added to Media Library!" });
      loadTab("media");
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Upload failed." });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (id) => {
    try {
      await api.delete(`/api/cms/media/${id}`);
      loadTab("media");
      setNotice({ type: "success", text: "Media deleted." });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Cannot delete media in use." });
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.patch("/api/cms/settings", settings);
      setSettings(data.settings);
      setNotice({ type: "success", text: "Website settings saved to MongoDB!" });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Failed to save settings." });
    }
  };

  const tabs = [
    { id: "banners", label: "Hero Banners", icon: LayoutTemplate },
    { id: "media", label: "Media Library", icon: ImageIcon },
    { id: "sections", label: "Homepage Sections", icon: Sliders },
    { id: "campaigns", label: "Campaigns", icon: Megaphone },
    { id: "about", label: "About Us", icon: BookOpen },
    { id: "policies", label: "Policies & Legal", icon: FileText },
    { id: "faqs", label: "FAQs", icon: HelpCircle },
    { id: "inquiries", label: "Contact Inquiries", icon: MessageSquare },
    { id: "settings", label: "Site & SEO Settings", icon: Settings },
  ];

  const previewImg = bannerForm.desktopImage || bannerForm.mobileImage;

  const content = (
      <main className={embedded ? "space-y-4" : "mx-auto max-w-7xl px-4 pt-32 pb-24 sm:px-6 lg:px-8"}>
        <div className="mb-6">
          <p className="text-xs font-medium tracking-widest uppercase text-[#790d16]">
            Website CMS & Cloudinary Media
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#33221c]">
            Manage Entire <span className="text-[#790d16]">Website Content</span>
          </h1>
        </div>

        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setNotice({ type: "", text: "" });
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium ${
                  tab === t.id
                    ? "bg-[#790d16] text-white"
                    : "border border-[#790d16]/15 bg-white text-[#33221c]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {notice.text && (
          <div
            className={`mb-5 flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs ${
              notice.type === "success"
                ? "border-[#15803d]/25 bg-[#f0fdf4] text-[#15803d]"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {notice.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {notice.text}
          </div>
        )}

        {/* HERO BANNERS */}
        {tab === "banners" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form onSubmit={handleSaveBanner} className="space-y-3 rounded-3xl border border-[#790d16]/12 bg-white/95 p-5 shadow-sm lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">
                  {editingBannerId ? "Edit Hero Slide" : "Add Hero Slide"}
                </h2>
                {editingBannerId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBannerId(null);
                      setBannerForm(EMPTY_BANNER);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[#790d16] hover:underline"
                  >
                    <X className="h-3 w-3" /> Cancel
                  </button>
                )}
              </div>

              <input required placeholder="Banner Title" value={bannerForm.title} onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm" />
              <textarea rows={2} placeholder="Subtitle" value={bannerForm.subtitle} onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Badge Text" value={bannerForm.badgeText} onChange={(e) => setBannerForm({ ...bannerForm, badgeText: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
                <input type="number" placeholder="Order (0,1,2)" value={bannerForm.sortOrder} onChange={(e) => setBannerForm({ ...bannerForm, sortOrder: Number(e.target.value) })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Button Text" value={bannerForm.buttonText} onChange={(e) => setBannerForm({ ...bannerForm, buttonText: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
                <input placeholder="Link (/menu)" value={bannerForm.buttonLink} onChange={(e) => setBannerForm({ ...bannerForm, buttonLink: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-[#790d16]/30 bg-[#fff5f3] py-2 text-[11px] text-[#790d16]">
                  <Upload className="h-3.5 w-3.5" /> {bannerForm.desktopImage ? "Replace Desktop" : "Desktop Banner"}
                  <input type="file" accept="image/*" onChange={(e) => handleBannerFile(e, "desktopImage")} className="hidden" />
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-[#790d16]/30 bg-[#fff5f3] py-2 text-[11px] text-[#790d16]">
                  <Upload className="h-3.5 w-3.5" /> {bannerForm.mobileImage ? "Replace Mobile" : "Mobile Banner"}
                  <input type="file" accept="image/*" onChange={(e) => handleBannerFile(e, "mobileImage")} className="hidden" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[10px] text-[#33221c]/55">Start Date</span>
                  <input type="date" value={bannerForm.startsAt} onChange={(e) => setBannerForm({ ...bannerForm, startsAt: e.target.value })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-1.5" />
                </div>
                <div>
                  <span className="text-[10px] text-[#33221c]/55">End Date</span>
                  <input type="date" value={bannerForm.expiresAt} onChange={(e) => setBannerForm({ ...bannerForm, expiresAt: e.target.value })} className="w-full rounded-xl border border-[#790d16]/15 px-3 py-1.5" />
                </div>
              </div>

              {/* Live Preview before Publishing */}
              {(bannerForm.title || previewImg) && (
                <div className="overflow-hidden rounded-2xl border border-[#f8c28b]/50 bg-gradient-to-br from-[#4a070d] to-[#790d16] p-4 text-white">
                  <p className="mb-1.5 inline-flex items-center gap-1 text-[10px] tracking-widest uppercase text-[#f8c28b]">
                    <Eye className="h-3 w-3" /> Live Preview
                  </p>
                  {previewImg && (
                    <img src={previewImg} alt="Preview" className="mb-2 h-24 w-full rounded-xl object-cover" />
                  )}
                  <p className="text-sm font-semibold">{bannerForm.title || "Banner Title"}</p>
                  {bannerForm.subtitle && <p className="text-[11px] text-white/80">{bannerForm.subtitle}</p>}
                </div>
              )}

              <button type="submit" disabled={uploading} className="w-full rounded-full bg-[#790d16] py-2.5 text-sm font-medium text-white disabled:opacity-50">
                <Plus className="inline h-4 w-4 mr-1" />
                {uploading ? "Uploading..." : editingBannerId ? "Save Banner Changes" : "Publish Banner"}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {banners.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#790d16]/20 bg-white/85 p-8 text-center text-xs text-[#33221c]/60">
                  No custom hero banners yet. Default royal hero displays until you publish one.
                </p>
              ) : (
                banners.map((b) => (
                  <div key={b._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#790d16]/12 bg-white p-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {(b.desktopImage || b.mobileImage) && (
                        <img src={b.desktopImage || b.mobileImage} alt={b.title} className="h-12 w-20 shrink-0 rounded-lg object-cover" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#33221c]">{b.title}</p>
                        <p className="text-[11px] text-[#33221c]/60">
                          Order #{b.sortOrder} • {b.buttonText} → {b.buttonLink}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => startEditBanner(b)} className="rounded-full border border-[#790d16]/20 px-2.5 py-1 text-[10px] text-[#790d16]" aria-label="Edit banner">
                        <Edit3 className="inline h-3 w-3 mr-0.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.patch(`/api/cms/banners/${b._id}`, { isActive: !b.isActive });
                          loadTab("banners");
                        }}
                        className={`rounded-full px-3 py-1 text-[10px] font-medium ${b.isActive ? "bg-[#15803d]/12 text-[#15803d]" : "bg-red-100 text-red-700"}`}
                      >
                        {b.isActive ? "Active" : "Hidden"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/api/cms/banners/${b._id}`);
                          loadTab("banners");
                        }}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* MEDIA LIBRARY */}
        {tab === "media" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#790d16]/12 bg-white p-4">
              <select value={mediaFolder} onChange={(e) => setMediaFolder(e.target.value)} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs">
                {MEDIA_FOLDERS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#790d16] px-4 py-2 text-xs font-medium text-white">
                <Upload className="h-3.5 w-3.5" /> {uploading ? "Uploading..." : "Upload to Cloudinary"}
                <input type="file" accept="image/*" onChange={handleMediaUpload} className="hidden" />
              </label>
              <input placeholder="Search filename..." value={mediaSearch} onChange={(e) => setMediaSearch(e.target.value)} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
              <select value={mediaFilter} onChange={(e) => setMediaFilter(e.target.value)} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs">
                <option value="all">All Folders</option>
                {MEDIA_FOLDERS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>

            {media.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#790d16]/20 bg-white/85 p-10 text-center text-xs text-[#33221c]/60">
                No uploaded Cloudinary media assets yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {media.map((asset) => (
                  <div key={asset._id} className="overflow-hidden rounded-2xl border border-[#790d16]/12 bg-white shadow-xs">
                    <img src={asset.secureUrl} alt={asset.filename} className="h-32 w-full object-cover" loading="lazy" />
                    <div className="p-2.5 text-[11px]">
                      <p className="truncate font-medium">{asset.filename}</p>
                      <p className="text-[10px] text-[#33221c]/50">{asset.width}×{asset.height} • {Math.round((asset.bytes || 0) / 1024)} KB</p>
                      <div className="mt-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(asset.secureUrl);
                            setCopiedId(asset._id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[#790d16]"
                        >
                          {copiedId === asset._id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedId === asset._id ? "Copied" : "URL"}
                        </button>
                        <button type="button" onClick={() => handleDeleteMedia(asset._id)} className="text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* HOMEPAGE SECTIONS */}
        {tab === "sections" && (
          <div className="space-y-2.5">
            {sections.map((s) => (
              <div key={s._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#790d16]/12 bg-white px-5 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-[#33221c]">{s.title}</p>
                  <p className="text-[11px] text-[#33221c]/55">key: {s.key}</p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-[#33221c]/60">
                    Order:
                    <input
                      type="number"
                      defaultValue={s.sortOrder}
                      onBlur={async (e) => {
                        await api.patch(`/api/cms/sections/${s._id}`, { sortOrder: Number(e.target.value) });
                        loadTab("sections");
                      }}
                      className="ml-1.5 w-14 rounded-lg border border-[#790d16]/15 px-2 py-1 text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.patch(`/api/cms/sections/${s._id}`, { isVisible: !s.isVisible });
                      loadTab("sections");
                    }}
                    className={`rounded-full px-3.5 py-1 text-xs font-medium ${s.isVisible ? "bg-[#15803d] text-white" : "bg-gray-200 text-gray-700"}`}
                  >
                    {s.isVisible ? "Visible" : "Hidden"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CAMPAIGNS */}
        {tab === "campaigns" && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.post("/api/cms/campaigns", campForm);
                setCampForm({ title: "", subtitle: "", couponCode: "", ctaLink: "/menu" });
                loadTab("campaigns");
              }}
              className="grid gap-2 rounded-2xl border border-[#790d16]/12 bg-white p-4 sm:grid-cols-4"
            >
              <input required placeholder="Campaign Title" value={campForm.title} onChange={(e) => setCampForm({ ...campForm, title: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
              <input placeholder="Subtitle" value={campForm.subtitle} onChange={(e) => setCampForm({ ...campForm, subtitle: e.target.value })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs" />
              <input placeholder="Coupon Code" value={campForm.couponCode} onChange={(e) => setCampForm({ ...campForm, couponCode: e.target.value.toUpperCase() })} className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-xs uppercase" />
              <button type="submit" className="rounded-xl bg-[#790d16] px-4 py-2 text-xs font-medium text-white">Add Campaign</button>
            </form>
            <div className="space-y-2">
              {campaigns.map((c) => (
                <div key={c._id} className="flex items-center justify-between rounded-2xl border border-[#790d16]/12 bg-white p-4 text-xs">
                  <span><strong>{c.title}</strong> {c.couponCode ? `• ${c.couponCode}` : ""}</span>
                  <button type="button" onClick={async () => { await api.delete(`/api/cms/campaigns/${c._id}`); loadTab("campaigns"); }} className="text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WEBSITE SETTINGS */}
        {tab === "settings" && settings && (
          <form onSubmit={handleSaveSettings} className="max-w-2xl space-y-3 rounded-3xl border border-[#790d16]/12 bg-white p-6 shadow-sm text-xs">
            <h2 className="text-base font-semibold">Global Website Settings</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={settings.brandName || ""} onChange={(e) => setSettings({ ...settings, brandName: e.target.value })} placeholder="Brand Name" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.tagline || ""} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} placeholder="Tagline" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
            </div>

            <label className="flex items-center gap-2 pt-2 font-medium">
              <input
                type="checkbox"
                checked={Boolean(settings.announcementBar?.enabled)}
                onChange={(e) => setSettings({ ...settings, announcementBar: { ...settings.announcementBar, enabled: e.target.checked } })}
              />
              Enable Top Announcement Bar
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={settings.announcementBar?.text || ""} onChange={(e) => setSettings({ ...settings, announcementBar: { ...settings.announcementBar, text: e.target.value } })} placeholder="Announcement text" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.announcementBar?.link || ""} onChange={(e) => setSettings({ ...settings, announcementBar: { ...settings.announcementBar, link: e.target.value } })} placeholder="Announcement link (/menu)" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
            </div>

            <p className="pt-2 font-semibold text-[#790d16]">Contact & Footer</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={settings.contactPhone || ""} onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })} placeholder="Support Phone" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.contactEmail || ""} onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })} placeholder="Support Email" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.contactAddress || ""} onChange={(e) => setSettings({ ...settings, contactAddress: e.target.value })} placeholder="HQ Address" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.supportHours || ""} onChange={(e) => setSettings({ ...settings, supportHours: e.target.value })} placeholder="Support Hours" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
            </div>

            <p className="pt-2 font-semibold text-[#790d16]">Social Media Links</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={settings.socialLinks?.instagram || ""} onChange={(e) => setSettings({ ...settings, socialLinks: { ...settings.socialLinks, instagram: e.target.value } })} placeholder="Instagram URL" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.socialLinks?.facebook || ""} onChange={(e) => setSettings({ ...settings, socialLinks: { ...settings.socialLinks, facebook: e.target.value } })} placeholder="Facebook URL" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.socialLinks?.youtube || ""} onChange={(e) => setSettings({ ...settings, socialLinks: { ...settings.socialLinks, youtube: e.target.value } })} placeholder="YouTube URL" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
              <input value={settings.socialLinks?.whatsapp || ""} onChange={(e) => setSettings({ ...settings, socialLinks: { ...settings.socialLinks, whatsapp: e.target.value } })} placeholder="WhatsApp Number / Link" className="rounded-xl border border-[#790d16]/15 px-3 py-2" />
            </div>

            <textarea rows={2} value={settings.footerAbout || ""} onChange={(e) => setSettings({ ...settings, footerAbout: e.target.value })} placeholder="Footer brand description" className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2" />
            <input value={settings.copyrightText || ""} onChange={(e) => setSettings({ ...settings, copyrightText: e.target.value })} placeholder="Copyright text" className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2" />

            <p className="pt-2 font-semibold text-[#790d16]">Delivery, Tax & Packaging Pricing (Backend Authoritative)</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[#33221c]/70">Tax (₹ flat)</span>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryPricing?.taxFlatInr ?? 2}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryPricing: {
                        ...settings.deliveryPricing,
                        taxFlatInr: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#33221c]/70">Packaging Fee (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryPricing?.packagingFeeInr ?? 5}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryPricing: {
                        ...settings.deliveryPricing,
                        packagingFeeInr: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#33221c]/70">Free Delivery Above (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryPricing?.freeDeliveryThreshold ?? 499}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryPricing: {
                        ...settings.deliveryPricing,
                        freeDeliveryThreshold: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#33221c]/70">Base Delivery Fee (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryPricing?.baseDeliveryFee ?? 29}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryPricing: {
                        ...settings.deliveryPricing,
                        baseDeliveryFee: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#33221c]/70">Per km Fee (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryPricing?.perKmFee ?? 10}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryPricing: {
                        ...settings.deliveryPricing,
                        perKmFee: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#33221c]/70">Max Delivery Fee (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryPricing?.maxDeliveryFee ?? 69}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryPricing: {
                        ...settings.deliveryPricing,
                        maxDeliveryFee: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2"
                />
              </label>
            </div>

            <button type="submit" className="rounded-full bg-[#790d16] px-6 py-2.5 text-xs font-medium text-white">
              Save Website Settings
            </button>
          </form>
        )}

        {/* ABOUT US CMS TAB */}
        {tab === "about" && settings && (
          <form onSubmit={handleSaveSettings} className="space-y-4 rounded-3xl border border-[#790d16]/12 bg-white p-5 text-xs shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-[#790d16]">About Us Page Content</h2>
            <p className="text-[11px] text-[#6b5a54]">Changes appear live on /about without redeploying.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["aboutText", "About RG Biryani King"],
                ["story", "Our Story"],
                ["mission", "Our Mission"],
                ["vision", "Our Vision"],
                ["pureVegCommitment", "100% Pure Vegetarian Commitment"],
                ["qualityFreshness", "Quality & Freshness"],
                ["foodPreparation", "Food Preparation Standards"],
              ].map(([key, label]) => (
                <label key={key} className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-[#33221c]">{label}</span>
                  <textarea
                    rows={3}
                    value={settings.aboutContent?.[key] || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        aboutContent: { ...(settings.aboutContent || {}), [key]: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2"
                  />
                </label>
              ))}
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#33221c]">About Banner Image URL (Cloudinary)</span>
                <input
                  value={settings.aboutContent?.bannerImage || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      aboutContent: { ...(settings.aboutContent || {}), bannerImage: e.target.value },
                    })
                  }
                  placeholder="https://res.cloudinary.com/..."
                  className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2"
                />
              </label>
            </div>
            <button type="submit" className="rounded-full bg-[#790d16] px-6 py-2.5 text-xs font-semibold text-white">
              Save About Us Content
            </button>
          </form>
        )}

        {/* POLICIES & VERSION MANAGEMENT TAB */}
        {tab === "policies" && (
          <div className="space-y-4 rounded-3xl border border-[#790d16]/12 bg-white p-5 text-xs shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#790d16]">Legal &amp; Policy Version Manager</h2>
                <p className="text-[11px] text-[#6b5a54]">Save drafts, publish new versions, and keep full audit history.</p>
              </div>
              <select
                value={selectedPolicySlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  setSelectedPolicySlug(slug);
                  const latest = policyDocs.find((p) => p.slug === slug);
                  const meta = policyCatalog.find((c) => c.slug === slug);
                  setPolicyDraft({
                    title: latest?.title || meta?.title || slug,
                    content: latest?.content || "",
                    changeNote: "",
                  });
                }}
                className="rounded-xl border border-[#790d16]/20 bg-[#fffaf6] px-3 py-2 font-medium text-[#241916]"
              >
                {policyCatalog.map((p) => (
                  <option key={p.slug} value={p.slug}>{p.title}</option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              <input
                placeholder="Policy Title"
                value={policyDraft.title}
                onChange={(e) => setPolicyDraft({ ...policyDraft, title: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2"
              />
              <textarea
                rows={8}
                placeholder="Write complete policy content here (scripts and unsafe HTML are automatically stripped)..."
                value={policyDraft.content}
                onChange={(e) => setPolicyDraft({ ...policyDraft, content: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2 leading-relaxed"
              />
              <input
                placeholder="Change note / audit reason (optional)"
                value={policyDraft.changeNote}
                onChange={(e) => setPolicyDraft({ ...policyDraft, changeNote: e.target.value })}
                className="w-full rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const { data } = await api.post(`/api/cms/policies-admin/${selectedPolicySlug}`, {
                        ...policyDraft,
                        publishNow: false,
                      });
                      setNotice({ type: "success", text: data.message });
                      setPolicyDraft({ ...policyDraft, changeNote: "" });
                      loadTab("policies");
                    } catch (err) {
                      setNotice({ type: "error", text: err.userMessage || "Failed to save draft." });
                    }
                  }}
                  className="rounded-full border border-[#790d16]/30 px-5 py-2 font-semibold text-[#790d16]"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const { data } = await api.post(`/api/cms/policies-admin/${selectedPolicySlug}`, {
                        ...policyDraft,
                        publishNow: true,
                      });
                      setNotice({ type: "success", text: data.message });
                      setPolicyDraft({ ...policyDraft, changeNote: "" });
                      loadTab("policies");
                    } catch (err) {
                      setNotice({ type: "error", text: err.userMessage || "Failed to publish policy." });
                    }
                  }}
                  className="rounded-full bg-[#790d16] px-5 py-2 font-semibold text-white"
                >
                  Publish New Version
                </button>
              </div>
            </div>

            {/* Version History */}
            <div className="border-t border-[#790d16]/10 pt-4">
              <h3 className="mb-2 text-xs font-bold text-[#790d16]">Version History</h3>
              {policyDocs.filter((d) => d.slug === selectedPolicySlug).length === 0 ? (
                <p className="text-[11px] text-[#6b5a54]">No custom versions saved yet. Public page uses default official copy.</p>
              ) : (
                <div className="space-y-2">
                  {policyDocs
                    .filter((d) => d.slug === selectedPolicySlug)
                    .map((d) => (
                      <div key={d._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#790d16]/10 bg-[#fffaf6] p-3">
                        <div>
                          <span className="font-bold text-[#790d16]">v{d.version}.0</span>
                          <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${d.status === "PUBLISHED" ? "bg-[#15803d]/12 text-[#15803d]" : "bg-amber-100 text-amber-800"}`}>
                            {d.status}
                          </span>
                          <p className="mt-0.5 text-[11px] text-[#6b5a54]">
                            {new Date(d.updatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                            {d.changeNote ? ` • ${d.changeNote}` : ""}
                          </p>
                        </div>
                        {d.status !== "PUBLISHED" && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/api/cms/policies-admin/${d._id}/publish`);
                              setNotice({ type: "success", text: `v${d.version}.0 published live.` });
                              loadTab("policies");
                            }}
                            className="rounded-full bg-[#15803d] px-3 py-1 text-[11px] font-semibold text-white"
                          >
                            Publish
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FAQS CMS TAB */}
        {tab === "faqs" && settings && (
          <div className="space-y-4 rounded-3xl border border-[#790d16]/12 bg-white p-5 text-xs shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-[#790d16]">Frequently Asked Questions (Live /faq)</h2>
            <div className="grid gap-2 sm:grid-cols-1">
              <input
                placeholder="Question"
                value={faqDraft.question}
                onChange={(e) => setFaqDraft({ ...faqDraft, question: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2"
              />
              <textarea
                rows={2}
                placeholder="Answer"
                value={faqDraft.answer}
                onChange={(e) => setFaqDraft({ ...faqDraft, answer: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 bg-[#fffaf6] px-3 py-2"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!faqDraft.question.trim() || !faqDraft.answer.trim()) return;
                  const nextFaqs = [
                    ...(settings.faqs || []),
                    { question: faqDraft.question.trim(), answer: faqDraft.answer.trim(), isActive: true, sortOrder: (settings.faqs?.length || 0) + 1 },
                  ];
                  const { data } = await api.patch("/api/cms/settings", { faqs: nextFaqs });
                  setSettings(data.settings);
                  setFaqDraft({ question: "", answer: "" });
                  setNotice({ type: "success", text: "FAQ added!" });
                }}
                className="w-fit rounded-full bg-[#790d16] px-5 py-2 font-semibold text-white"
              >
                + Add FAQ
              </button>
            </div>
            <div className="space-y-2 pt-2">
              {(settings.faqs || []).map((f, idx) => (
                <div key={idx} className="flex items-start justify-between gap-2 rounded-xl border border-[#790d16]/10 bg-[#fffaf6] p-3">
                  <div>
                    <p className="font-semibold text-[#241916]">{f.question}</p>
                    <p className="mt-1 text-[11px] text-[#6b5a54]">{f.answer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextFaqs = (settings.faqs || []).filter((_, i) => i !== idx);
                      const { data } = await api.patch("/api/cms/settings", { faqs: nextFaqs });
                      setSettings(data.settings);
                    }}
                    className="rounded-full border border-red-200 px-2.5 py-1 text-[10px] font-semibold text-red-600"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CONTACT INQUIRIES TAB */}
        {tab === "inquiries" && (
          <div className="space-y-3 rounded-3xl border border-[#790d16]/12 bg-white p-5 text-xs shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#790d16]">
                Contact Us Form Submissions ({inquiries.length})
              </h2>
              <div className="flex items-center gap-2">
                <select
                  value={inquiryFilter}
                  onChange={(e) => setInquiryFilter(e.target.value)}
                  className="rounded-xl border border-[#790d16]/20 bg-[#fffaf6] px-3 py-1.5 text-xs font-medium"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                </select>
                <button
                  type="button"
                  onClick={() => loadTab("inquiries")}
                  className="rounded-full border border-[#790d16]/25 px-3 py-1.5 text-xs font-medium text-[#790d16] hover:bg-[#fff5f3]"
                >
                  Refresh
                </button>
              </div>
            </div>
            {inquiries.filter((inq) => inquiryFilter === "ALL" || inq.status === inquiryFilter).length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#790d16]/20 py-8 text-center text-[#6b5a54]">
                No Contact Us submissions found.
              </p>
            ) : (
              inquiries
                .filter((inq) => inquiryFilter === "ALL" || inq.status === inquiryFilter)
                .map((inq) => (
                  <div key={inq._id} className="rounded-2xl border border-[#790d16]/12 bg-[#fffaf6] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[#790d16]">{inq.subject}</p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              inq.status === "RESOLVED"
                                ? "bg-[#15803d]/12 text-[#15803d]"
                                : inq.status === "IN_PROGRESS"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-[#790d16]/10 text-[#790d16]"
                            }`}
                          >
                            {inq.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#6b5a54]">
                          {inq.name} {inq.phone ? `• ${inq.phone}` : ""} {inq.email ? `• ${inq.email}` : ""}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#6b5a54]/80">
                          {new Date(inq.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                        </p>
                      </div>
                      <ActionMenu
                        label={`Actions for inquiry from ${inq.name}`}
                        items={[
                          {
                            id: "open",
                            label: "Mark OPEN",
                            icon: AlertCircle,
                            hidden: inq.status === "OPEN",
                            onClick: async () => {
                              await api.patch(`/api/cms/inquiries/${inq._id}`, { status: "OPEN" });
                              setNotice({ type: "success", text: "Inquiry marked OPEN." });
                              loadTab("inquiries");
                            },
                          },
                          {
                            id: "progress",
                            label: "Mark IN PROGRESS",
                            icon: Edit3,
                            hidden: inq.status === "IN_PROGRESS",
                            onClick: async () => {
                              await api.patch(`/api/cms/inquiries/${inq._id}`, { status: "IN_PROGRESS" });
                              setNotice({ type: "success", text: "Inquiry marked IN PROGRESS." });
                              loadTab("inquiries");
                            },
                          },
                          {
                            id: "resolve",
                            label: "Mark RESOLVED",
                            icon: CheckCircle2,
                            hidden: inq.status === "RESOLVED",
                            onClick: async () => {
                              await api.patch(`/api/cms/inquiries/${inq._id}`, { status: "RESOLVED" });
                              setNotice({ type: "success", text: "Inquiry marked RESOLVED." });
                              loadTab("inquiries");
                            },
                          },
                          {
                            id: "delete",
                            label: "Delete Inquiry",
                            icon: Trash2,
                            danger: true,
                            confirmTitle: "Delete Contact Inquiry?",
                            confirmMessage: `Permanently delete inquiry from ${inq.name}?`,
                            onClick: async () => {
                              await api.delete(`/api/cms/inquiries/${inq._id}`);
                              setNotice({ type: "success", text: "Inquiry deleted." });
                              loadTab("inquiries");
                            },
                          },
                        ]}
                      />
                    </div>
                    <p className="mt-2 whitespace-pre-line text-xs text-[#241916]">{inq.message}</p>
                  </div>
                ))
            )}
          </div>
        )}
      </main>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen">
      <Header />
      {content}
      <Footer />
    </div>
  );
};

export default AdminCms;
