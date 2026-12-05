import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  LayoutGrid,
  Newspaper,
  Plus,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type {
  CmsPost,
  ContentCategory,
  MediaKind,
  MediaUploadItem,
  SitePageKey,
  SitePartType,
  SiteSectionItem,
} from '../types/eduquizz.ts';
import {
  createMediaUpload,
  deleteCmsPost,
  deleteContentCategory,
  deleteMediaUpload,
  deleteSiteSection,
  readFileAsBase64,
  saveCmsPost,
  saveContentCategory,
  saveSiteSection,
  updateMediaUpload,
} from '../lib/firestoreService.ts';
import { Button, Card, EmptyState } from './ui/DesignSystem.tsx';

type NoticeFn = (notice: { tone: 'info' | 'success' | 'error'; message: string }) => void;

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl px-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white';

// ============================================================================
// 1. PARTS & SECTIONS MANAGER
// ============================================================================

export function AdminSectionsPanel({
  sections,
  uploads,
  onReload,
  onNotify,
}: {
  sections: SiteSectionItem[];
  uploads: MediaUploadItem[];
  onReload: () => Promise<void>;
  onNotify: NoticeFn;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pageKey, setPageKey] = useState<SitePageKey>('landing');
  const [sectionKey, setSectionKey] = useState('');
  const [partType, setPartType] = useState<SitePartType>('feature');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video'>('none');
  const [mediaUrl, setMediaUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [order, setOrder] = useState(1);
  const [visible, setVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setPageKey('landing');
    setSectionKey('');
    setPartType('feature');
    setTitle('');
    setSubtitle('');
    setBody('');
    setMediaType('none');
    setMediaUrl('');
    setCtaLabel('');
    setCtaUrl('');
    setOrder(sections.length + 1);
    setVisible(true);
  };

  const startEdit = (item: SiteSectionItem) => {
    setEditingId(item.id);
    setPageKey(item.pageKey);
    setSectionKey(item.sectionKey);
    setPartType(item.partType);
    setTitle(item.title);
    setSubtitle(item.subtitle || '');
    setBody(item.body);
    setMediaType(item.mediaType || 'none');
    setMediaUrl(item.mediaUrl || '');
    setCtaLabel(item.ctaLabel || '');
    setCtaUrl(item.ctaUrl || '');
    setOrder(item.order);
    setVisible(item.visible);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify({ tone: 'error', message: 'Section title is required.' });
      return;
    }
    setSaving(true);
    try {
      await saveSiteSection({
        id: editingId || undefined,
        pageKey,
        sectionKey: sectionKey.trim() || title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        partType,
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        body: body.trim(),
        mediaType: mediaUrl.trim() ? (mediaType === 'none' ? 'image' : mediaType) : 'none',
        mediaUrl: mediaUrl.trim() || undefined,
        ctaLabel: ctaLabel.trim() || undefined,
        ctaUrl: ctaUrl.trim() || undefined,
        order: Number(order) || 0,
        visible,
      });
      onNotify({ tone: 'success', message: editingId ? 'Section updated.' : 'New page part/section added.' });
      resetForm();
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to save section.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisible = async (item: SiteSectionItem) => {
    setSaving(true);
    try {
      await saveSiteSection({ ...item, visible: !item.visible });
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to update visibility.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    try {
      await deleteSiteSection(id);
      if (editingId === id) resetForm();
      onNotify({ tone: 'info', message: 'Section removed.' });
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to delete section.' });
    } finally {
      setSaving(false);
    }
  };

  const mediaCandidates = uploads.filter((u) => u.mediaType === 'image' || u.mediaType === 'video');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
            <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
              {editingId ? 'Edit Page Part / Section' : 'Add Page Part / Section'}
            </h2>
          </div>
          {editingId && (
            <Button size="sm" variant="ghost" onClick={resetForm}>
              Cancel Edit
            </Button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">Page</label>
              <select
                value={pageKey}
                onChange={(e) => setPageKey(e.target.value as SitePageKey)}
                className={INPUT_CLASS}
              >
                <option value="landing">Landing Page</option>
                <option value="dashboard">Dashboard</option>
                <option value="promo">Promo Area</option>
                <option value="footer">Footer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">Part Type</label>
              <select
                value={partType}
                onChange={(e) => setPartType(e.target.value as SitePartType)}
                className={INPUT_CLASS}
              >
                <option value="hero">Hero Part</option>
                <option value="feature">Feature Block</option>
                <option value="banner">Banner</option>
                <option value="announcement">Announcement</option>
                <option value="spotlight">Spotlight</option>
                <option value="custom">Custom Section</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-[#463D5E] dark:text-[#CFC7E6]">Order</label>
              <input
                type="number"
                min={0}
                max={999}
                value={order}
                onChange={(e) => setOrder(Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <input
            type="text"
            placeholder="Section Title (e.g. National CBC Term 2 Readiness)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT_CLASS}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Subtitle / Kicker (optional)"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              placeholder="Section key slug (auto if blank)"
              value={sectionKey}
              onChange={(e) => setSectionKey(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <textarea
            rows={3}
            placeholder="Section body content..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-xl p-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as 'none' | 'image' | 'video')}
              className={INPUT_CLASS}
            >
              <option value="none">No Media</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
            </select>
            <input
              type="text"
              placeholder="Image or Video URL (/api/media/... or https://...)"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              className={`sm:col-span-2 ${INPUT_CLASS}`}
            />
          </div>

          {mediaCandidates.length > 0 && (
            <div>
              <label className="block text-xs font-medium mb-1 text-[#5C5375] dark:text-[#A99FC4]">
                Or pick from Media & Uploads Library
              </label>
              <select
                value=""
                onChange={(e) => {
                  const chosen = mediaCandidates.find((u) => u.id === e.target.value);
                  if (chosen) {
                    setMediaUrl(chosen.storageUrl);
                    setMediaType(chosen.mediaType === 'video' ? 'video' : 'image');
                  }
                }}
                className={INPUT_CLASS}
              >
                <option value="">Choose uploaded image or video...</option>
                {mediaCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    [{u.mediaType.toUpperCase()}] {u.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="CTA Button Label (optional)"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              placeholder="CTA URL (https://... or /...)"
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#463D5E] dark:text-[#CFC7E6]">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            Visible on live pages
          </label>

          <div>
            <Button type="submit" disabled={saving}>
              <Plus className="w-4 h-4" />
              {editingId ? 'Save Section Changes' : 'Add Page Part / Section'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <h3 className="text-base font-bold font-display text-[#171226] dark:text-white mb-4">
          Managed Parts & Sections ({sections.length})
        </h3>
        {sections.length === 0 ? (
          <EmptyState
            title="No custom parts or sections yet"
            description="Create a banner, spotlight, announcement, or custom page section on the left."
          />
        ) : (
          <div className="space-y-3">
            {sections.map((sec) => (
              <div
                key={sec.id}
                className="p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                    #{sec.order} · {sec.pageKey} · {sec.partType} · {sec.visible ? 'Visible' : 'Hidden'}
                  </p>
                  <p className="font-semibold text-sm text-[#171226] dark:text-white">{sec.title}</p>
                  {sec.subtitle && (
                    <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">{sec.subtitle}</p>
                  )}
                  <p className="mt-1 text-xs text-[#463D5E] dark:text-[#CFC7E6] line-clamp-2">{sec.body}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startEdit(sec)}
                    aria-label={`Edit ${sec.title}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleToggleVisible(sec)}
                    aria-label={sec.visible ? 'Hide section' : 'Show section'}
                  >
                    {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleDelete(sec.id)}
                    aria-label={`Delete ${sec.title}`}
                  >
                    <Trash2 className="w-4 h-4 text-[#DC2626]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ============================================================================
// 2. POSTS & CATEGORIES MANAGER
// ============================================================================

export function AdminPostsCategoriesPanel({
  categories,
  posts,
  uploads,
  onReload,
  onNotify,
}: {
  categories: ContentCategory[];
  posts: CmsPost[];
  uploads: MediaUploadItem[];
  onReload: () => Promise<void>;
  onNotify: NoticeFn;
}) {
  // Category state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#6D28D9');
  const [catOrder, setCatOrder] = useState(1);
  const [catActive, setCatActive] = useState(true);

  // Post state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postTitle, setPostTitle] = useState('');
  const [postExcerpt, setPostExcerpt] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postCategoryId, setPostCategoryId] = useState('');
  const [postCoverUrl, setPostCoverUrl] = useState('');
  const [postVideoUrl, setPostVideoUrl] = useState('');
  const [postStatus, setPostStatus] = useState<'published' | 'draft'>('published');
  const [postFeatured, setPostFeatured] = useState(false);

  const [saving, setSaving] = useState(false);

  const resetCat = () => {
    setEditingCatId(null);
    setCatName('');
    setCatDesc('');
    setCatColor('#6D28D9');
    setCatOrder(categories.length + 1);
    setCatActive(true);
  };

  const resetPost = () => {
    setEditingPostId(null);
    setPostTitle('');
    setPostExcerpt('');
    setPostBody('');
    setPostCategoryId(categories[0]?.id || '');
    setPostCoverUrl('');
    setPostVideoUrl('');
    setPostStatus('published');
    setPostFeatured(false);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      onNotify({ tone: 'error', message: 'Category name is required.' });
      return;
    }
    setSaving(true);
    try {
      await saveContentCategory({
        id: editingCatId || undefined,
        name: catName.trim(),
        description: catDesc.trim(),
        color: catColor,
        order: Number(catOrder) || 0,
        active: catActive,
      });
      onNotify({ tone: 'success', message: editingCatId ? 'Category updated.' : 'Category created.' });
      resetCat();
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to save category.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setSaving(true);
    try {
      await deleteContentCategory(id);
      if (editingCatId === id) resetCat();
      onNotify({ tone: 'info', message: 'Category removed.' });
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to remove category.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim()) {
      onNotify({ tone: 'error', message: 'Post title is required.' });
      return;
    }
    const matchedCat = categories.find((c) => c.id === postCategoryId);
    setSaving(true);
    try {
      await saveCmsPost({
        id: editingPostId || undefined,
        title: postTitle.trim(),
        excerpt: postExcerpt.trim(),
        body: postBody.trim(),
        categoryId: matchedCat?.id || undefined,
        categoryName: matchedCat?.name || undefined,
        coverImageUrl: postCoverUrl.trim() || undefined,
        videoUrl: postVideoUrl.trim() || undefined,
        status: postStatus,
        featured: postFeatured,
      });
      onNotify({ tone: 'success', message: editingPostId ? 'Post updated.' : 'Post saved.' });
      resetPost();
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to save post.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    setSaving(true);
    try {
      await deleteCmsPost(id);
      if (editingPostId === id) resetPost();
      onNotify({ tone: 'info', message: 'Post removed.' });
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to remove post.' });
    } finally {
      setSaving(false);
    }
  };

  const imageUploads = uploads.filter((u) => u.mediaType === 'image');
  const videoUploads = uploads.filter((u) => u.mediaType === 'video');

  return (
    <div className="space-y-6">
      {/* Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <FolderPlus className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
              <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                {editingCatId ? 'Edit Category' : 'Add Category'}
              </h2>
            </div>
            {editingCatId && (
              <Button size="sm" variant="ghost" onClick={resetCat}>
                Cancel
              </Button>
            )}
          </div>
          <form onSubmit={handleSaveCategory} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Category Name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Category color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="h-[42px] w-12 rounded-xl border border-[#DED7EC] dark:border-[#342B4F] bg-transparent cursor-pointer"
                />
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={catOrder}
                  onChange={(e) => setCatOrder(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <textarea
              rows={2}
              placeholder="Category description..."
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              className="w-full rounded-xl p-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white"
            />
            <label className="inline-flex items-center gap-2 text-xs text-[#463D5E] dark:text-[#CFC7E6]">
              <input type="checkbox" checked={catActive} onChange={(e) => setCatActive(e.target.checked)} />
              Active category
            </label>
            <div>
              <Button type="submit" disabled={saving}>
                <Plus className="w-4 h-4" />
                {editingCatId ? 'Update Category' : 'Add Category'}
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <h3 className="text-base font-bold font-display text-[#171226] dark:text-white mb-4">
            Categories ({categories.length})
          </h3>
          <div className="space-y-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color || '#6D28D9' }}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#171226] dark:text-white truncate">
                      {cat.name} {!cat.active && <span className="text-xs text-[#DC2626]">(Inactive)</span>}
                    </p>
                    <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] truncate">{cat.description || cat.slug}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingCatId(cat.id);
                      setCatName(cat.name);
                      setCatDesc(cat.description);
                      setCatColor(cat.color);
                      setCatOrder(cat.order);
                      setCatActive(cat.active);
                    }}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void handleDeleteCategory(cat.id)}>
                    <Trash2 className="w-4 h-4 text-[#DC2626]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Posts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-[#DB2777] dark:text-[#F472B6]" />
              <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                {editingPostId ? 'Edit Post / Article' : 'Create Post / Update'}
              </h2>
            </div>
            {editingPostId && (
              <Button size="sm" variant="ghost" onClick={resetPost}>
                Cancel
              </Button>
            )}
          </div>
          <form onSubmit={handleSavePost} className="space-y-3">
            <input
              type="text"
              placeholder="Post Title"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              className={INPUT_CLASS}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={postCategoryId}
                onChange={(e) => setPostCategoryId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={postStatus}
                onChange={(e) => setPostStatus(e.target.value as 'published' | 'draft')}
                className={INPUT_CLASS}
              >
                <option value="published">Published (Live)</option>
                <option value="draft">Draft (Hidden)</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Short Excerpt / Summary"
              value={postExcerpt}
              onChange={(e) => setPostExcerpt(e.target.value)}
              className={INPUT_CLASS}
            />
            <textarea
              rows={4}
              placeholder="Full post body..."
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              className="w-full rounded-xl p-3 text-sm bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-white"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <input
                  type="text"
                  placeholder="Cover Image URL (/api/media/... or https://...)"
                  value={postCoverUrl}
                  onChange={(e) => setPostCoverUrl(e.target.value)}
                  className={INPUT_CLASS}
                />
                {imageUploads.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => e.target.value && setPostCoverUrl(e.target.value)}
                    className="mt-1.5 w-full min-h-[36px] rounded-lg px-2.5 text-xs bg-white dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    <option value="">Pick image from uploads...</option>
                    {imageUploads.map((img) => (
                      <option key={img.id} value={img.storageUrl}>
                        {img.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Video URL (optional)"
                  value={postVideoUrl}
                  onChange={(e) => setPostVideoUrl(e.target.value)}
                  className={INPUT_CLASS}
                />
                {videoUploads.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => e.target.value && setPostVideoUrl(e.target.value)}
                    className="mt-1.5 w-full min-h-[36px] rounded-lg px-2.5 text-xs bg-white dark:bg-[#1B162C] border border-[#DED7EC] dark:border-[#342B4F]"
                  >
                    <option value="">Pick video from uploads...</option>
                    {videoUploads.map((vid) => (
                      <option key={vid.id} value={vid.storageUrl}>
                        {vid.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#463D5E] dark:text-[#CFC7E6]">
              <input type="checkbox" checked={postFeatured} onChange={(e) => setPostFeatured(e.target.checked)} />
              Featured post on Landing Page
            </label>

            <div>
              <Button type="submit" disabled={saving}>
                <Plus className="w-4 h-4" />
                {editingPostId ? 'Save Post Changes' : 'Publish Post'}
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <h3 className="text-base font-bold font-display text-[#171226] dark:text-white mb-4">
            Posts & Updates ({posts.length})
          </h3>
          {posts.length === 0 ? (
            <EmptyState title="No posts yet" description="Create your first CBC post, update, or teacher guide on the left." />
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC] flex items-center gap-1.5">
                      {post.featured && <Star className="w-3.5 h-3.5 text-[#D97706] fill-[#D97706]" />}
                      <span>{post.categoryName || 'General'}</span>
                      <span>·</span>
                      <span>{post.status === 'published' ? 'Published' : 'Draft'}</span>
                    </p>
                    <p className="font-semibold text-sm text-[#171226] dark:text-white">{post.title}</p>
                    <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4] line-clamp-2">
                      {post.excerpt || post.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingPostId(post.id);
                        setPostTitle(post.title);
                        setPostExcerpt(post.excerpt);
                        setPostBody(post.body);
                        setPostCategoryId(post.categoryId || '');
                        setPostCoverUrl(post.coverImageUrl || '');
                        setPostVideoUrl(post.videoUrl || '');
                        setPostStatus(post.status);
                        setPostFeatured(post.featured);
                      }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleDeletePost(post.id)}>
                      <Trash2 className="w-4 h-4 text-[#DC2626]" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

// ============================================================================
// 3. IMAGES, VIDEOS & FILE UPLOADS MANAGER
// ============================================================================

export function AdminMediaUploadsPanel({
  uploads,
  categories,
  onReload,
  onNotify,
}: {
  uploads: MediaUploadItem[];
  categories: ContentCategory[];
  onReload: () => Promise<void>;
  onNotify: NoticeFn;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | MediaKind>('all');
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaKind>('image');
  const [categoryId, setCategoryId] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setMediaType('image');
    setCategoryId('');
    setExternalUrl('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > Math.floor(3.5 * 1024 * 1024)) {
      onNotify({ tone: 'error', message: 'File exceeds the 3.5 MB upload limit.' });
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    if (file.type.startsWith('video/')) setMediaType('video');
    else if (file.type === 'application/pdf') setMediaType('document');
    else setMediaType('image');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify({ tone: 'error', message: 'Provide a media title.' });
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateMediaUpload(editingId, {
          title: title.trim(),
          mediaType,
          categoryId: categoryId || undefined,
          storageUrl: externalUrl.trim() || undefined,
        });
        onNotify({ tone: 'success', message: 'Media metadata updated.' });
      } else if (selectedFile) {
        const dataBase64 = await readFileAsBase64(selectedFile);
        await createMediaUpload({
          title: title.trim(),
          mediaType,
          categoryId: categoryId || undefined,
          mimeType: selectedFile.type,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          dataBase64,
        });
        onNotify({ tone: 'success', message: `Uploaded "${title.trim()}" to the hosting database.` });
      } else {
        if (!externalUrl.trim()) {
          onNotify({ tone: 'error', message: 'Select a file to upload or enter an image/video URL.' });
          setSaving(false);
          return;
        }
        await createMediaUpload({
          title: title.trim(),
          mediaType,
          categoryId: categoryId || undefined,
          storageUrl: externalUrl.trim(),
        });
        onNotify({ tone: 'success', message: 'External image/video saved to Media Library.' });
      }
      resetForm();
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Media upload failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    try {
      await deleteMediaUpload(id);
      if (editingId === id) resetForm();
      onNotify({ tone: 'info', message: 'Media asset deleted.' });
      await onReload();
    } catch (err) {
      onNotify({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to remove asset.' });
    } finally {
      setSaving(false);
    }
  };

  const copyUrl = async (item: MediaUploadItem) => {
    try {
      const fullUrl = item.storageUrl.startsWith('/') ? `${window.location.origin}${item.storageUrl}` : item.storageUrl;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      onNotify({ tone: 'info', message: `Media URL: ${item.storageUrl}` });
    }
  };

  const visibleUploads = uploads.filter((u) => filter === 'all' || u.mediaType === filter);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-[#6D28D9] dark:text-[#C084FC]" />
            <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
              {editingId ? 'Edit Media Asset' : 'Upload Image, Video, or Document'}
            </h2>
          </div>
          {editingId && (
            <Button size="sm" variant="ghost" onClick={resetForm}>
              Cancel Edit
            </Button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Asset Title (e.g. Science Lab Banner)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={INPUT_CLASS}
            />
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as MediaKind)}
              className={INPUT_CLASS}
            >
              <option value="image">Image</option>
              <option value="video">Video</option>
              <option value="document">PDF Document</option>
            </select>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">No Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {!editingId && (
            <div className="p-4 rounded-xl border-2 border-dashed border-[#DED7EC] dark:border-[#342B4F] bg-[#FAF9FC] dark:bg-[#1B162C]">
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-2">
                Upload from device (PNG, JPEG, WEBP, GIF, MP4, WEBM, OGG, PDF — max 3.5 MB)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/ogg,application/pdf"
                onChange={handleFileChange}
                className="block w-full text-xs text-[#5C5375] dark:text-[#A99FC4]"
              />
              {selectedFile && (
                <p className="mt-2 text-xs font-medium text-[#059669] dark:text-[#34D399]">
                  Selected: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                </p>
              )}
            </div>
          )}

          {!selectedFile && (
            <input
              type="text"
              placeholder="Or paste external Image / Video URL (https://... or /assets/...)"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              className={INPUT_CLASS}
            />
          )}

          <Button type="submit" disabled={saving}>
            <UploadCloud className="w-4 h-4" />
            {saving ? 'Saving...' : editingId ? 'Save Media Changes' : selectedFile ? 'Upload File' : 'Save Media URL'}
          </Button>
        </form>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-bold font-display text-[#171226] dark:text-white">
            Media & Uploads Library ({visibleUploads.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'image', 'video', 'document'] as const).map((kind) => (
              <Button
                key={kind}
                size="sm"
                variant={filter === kind ? 'primary' : 'outline'}
                onClick={() => setFilter(kind)}
              >
                {kind === 'all' ? 'All' : kind === 'image' ? 'Images' : kind === 'video' ? 'Videos' : 'Documents'}
              </Button>
            ))}
          </div>
        </div>

        {visibleUploads.length === 0 ? (
          <EmptyState
            title="No media items in this filter"
            description="Upload an image, video, or PDF above to reuse it across sections, posts, and campaigns."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleUploads.map((item) => (
              <div
                key={item.id}
                className="rounded-xl overflow-hidden bg-[#FAF9FC] dark:bg-[#1B162C] border border-[#EFEAF8] dark:border-[#2A2340] flex flex-col"
              >
                <div className="aspect-video bg-[#EFEAF8] dark:bg-[#130E22] flex items-center justify-center overflow-hidden">
                  {item.mediaType === 'image' ? (
                    <img src={item.storageUrl} alt={item.title} className="w-full h-full object-cover" />
                  ) : item.mediaType === 'video' ? (
                    item.storageUrl.endsWith('.mp4') ||
                    item.storageUrl.endsWith('.webm') ||
                    item.storageUrl.startsWith('/api/media/') ? (
                      <video src={item.storageUrl} controls className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[#6D28D9] dark:text-[#C084FC]">
                        <Film className="w-8 h-8" />
                        <span className="text-xs font-medium">External Video</span>
                      </div>
                    )
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-[#6D28D9] dark:text-[#C084FC]">
                      <FileText className="w-8 h-8" />
                      <span className="text-xs font-medium">PDF Document</span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC] flex items-center gap-1">
                      {item.mediaType === 'image' ? (
                        <ImageIcon className="w-3.5 h-3.5" />
                      ) : item.mediaType === 'video' ? (
                        <Film className="w-3.5 h-3.5" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" />
                      )}
                      {item.mediaType}
                      {item.fileSize > 0 ? ` · ${Math.round(item.fileSize / 1024)} KB` : ''}
                    </p>
                    <p className="font-semibold text-sm text-[#171226] dark:text-white truncate">{item.title}</p>
                    <p className="text-[11px] font-mono text-[#5C5375] dark:text-[#A99FC4] truncate">
                      {item.storageUrl}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => void copyUrl(item)}>
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === item.id ? 'Copied' : 'Copy URL'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(item.id);
                        setTitle(item.title);
                        setMediaType(item.mediaType);
                        setCategoryId(item.categoryId || '');
                        setExternalUrl(item.storageUrl);
                        setSelectedFile(null);
                      }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleDelete(item.id)}>
                      <Trash2 className="w-4 h-4 text-[#DC2626]" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
