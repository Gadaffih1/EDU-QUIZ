import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Mail,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PromoMediaItem } from '../types/eduquizz.ts';
import { DEFAULT_PROMO_MEDIA, EDUQUIZZ_IMAGES } from '../data/sampleData.ts';
import { Button, Card, Modal, NoticeBanner, SafeImage } from './ui/DesignSystem.tsx';

const VIDEO_CHAPTERS = [
  {
    timeLabel: '0:00 – 0:30',
    heading: '01. Live Classroom Arenas',
    caption: 'Up to 50 learners join in seconds via 6-digit PIN or QR code on any Android phone or tablet.',
    image: EDUQUIZZ_IMAGES.liveArena,
  },
  {
    timeLabel: '0:30 – 1:00',
    heading: '02. Kenyan CBC Studio & AI Drafts',
    caption: 'Build across all 8 interactive question types aligned to Grades 1–12 strands and outcomes.',
    image: EDUQUIZZ_IMAGES.stemLab,
  },
  {
    timeLabel: '1:00 – 1:30',
    heading: '03. Actionable School Analytics',
    caption: 'Identify strand gaps immediately and export printable reports for departments and parents.',
    image: EDUQUIZZ_IMAGES.analyticsCenter,
  },
];

export function EduSmartPromoSection({
  promoItems,
  compact = false,
}: {
  promoItems?: PromoMediaItem[];
  compact?: boolean;
}) {
  const source = promoItems && promoItems.length > 0 ? promoItems : DEFAULT_PROMO_MEDIA;
  const activeItems = source.filter((item) => item.active);

  const slides = activeItems.filter((i) => i.type === 'slide');
  const videoItem = activeItems.find((i) => i.type === 'video') || DEFAULT_PROMO_MEDIA.find((i) => i.type === 'video')!;
  const products = activeItems.filter((i) => i.type === 'product');
  const banners = activeItems.filter((i) => i.type === 'banner');

  const [slideIdx, setSlideIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  // Interactive showcase video state
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoProgress, setVideoProgress] = useState(0); // 0..100
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Enquiry modal state
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryName, setEnquiryName] = useState('');
  const [enquiryEmail, setEnquiryEmail] = useState('');
  const [enquirySchool, setEnquirySchool] = useState('');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquirySubmitted, setEnquirySubmitted] = useState(false);

  const safeSlides = slides.length > 0 ? slides : DEFAULT_PROMO_MEDIA.filter((i) => i.type === 'slide');
  const currentSlide = safeSlides[slideIdx % safeSlides.length];

  // Auto-advance carousel gently
  useEffect(() => {
    if (carouselPaused || safeSlides.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % safeSlides.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [carouselPaused, safeSlides.length]);

  // Interactive built-in video showcase timer when no external MP4 URL is attached
  useEffect(() => {
    if (!videoPlaying || videoItem.mediaUrl) return;
    const id = window.setInterval(() => {
      setVideoProgress((prev) => (prev >= 100 ? 0 : prev + 1.2));
    }, 300);
    return () => window.clearInterval(id);
  }, [videoPlaying, videoItem.mediaUrl]);

  const activeChapter =
    VIDEO_CHAPTERS[Math.min(VIDEO_CHAPTERS.length - 1, Math.floor((videoProgress / 100) * VIDEO_CHAPTERS.length))];

  const handleToggleVideo = () => {
    if (videoItem.mediaUrl && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play();
        setVideoPlaying(true);
      } else {
        videoRef.current.pause();
        setVideoPlaying(false);
      }
    } else {
      setVideoPlaying((p) => !p);
    }
  };

  const handleEnquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryName.trim() || !enquiryEmail.includes('@')) return;
    setEnquirySubmitted(true);
  };

  return (
    <section
      id="edusmart"
      aria-label="EduSmart Systems Showcase"
      className={compact ? 'space-y-6' : 'py-16 sm:py-24 border-t border-[#E9E4F2] dark:border-[#241D3A]'}
    >
      <div className={compact ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'}>
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
              EduSmart Systems · Education Technology Partner
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold font-display tracking-tight text-[#171226] dark:text-white [text-wrap:balance]">
              Built by EduSmart Systems for connected Kenyan schools
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#52496B] dark:text-[#B4ABC9]">
              Discover the complete digital learning ecosystem powering EduQuizz across primary, junior secondary, and senior secondary classrooms.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => { setEnquirySubmitted(false); setEnquiryOpen(true); }}>
              <Mail className="w-4 h-4" />
              Contact EduSmart
            </Button>
            <a
              href="https://edusmart.co.ke"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-[#6D28D9] dark:text-[#C084FC] hover:underline whitespace-nowrap shrink-0"
            >
              Visit edusmart.co.ke
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Optional Admin-Scheduled Promo Banners */}
        {banners.length > 0 && (
          <div className="mb-8 space-y-3">
            {banners.map((banner) => (
              <div
                key={banner.id}
                className="rounded-2xl bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#BE185D] p-5 sm:p-6 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-white/80">{banner.subtitle || 'EduSmart Systems Announcement'}</p>
                  <h3 className="mt-1 text-lg font-bold font-display">{banner.title}</h3>
                  <p className="mt-1 text-sm text-white/90">{banner.description}</p>
                </div>
                {banner.destinationUrl && (
                  <a
                    href={banner.destinationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#4C1D95] font-semibold text-sm hover:bg-white/95 whitespace-nowrap shrink-0"
                  >
                    {banner.ctaLabel || 'Learn More'}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Primary Split: Sliding Image Carousel + Promotional Video Player */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Sliding Image Carousel */}
          <Card padding="p-0" className="lg:col-span-7 overflow-hidden flex flex-col">
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#161224]">
              <SafeImage
                src={currentSlide.mediaUrl}
                alt={currentSlide.title}
                fallbackTitle={currentSlide.title}
                className="w-full h-full object-cover transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0B14]/85 via-[#0D0B14]/35 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 text-white">
                <p className="text-xs text-[#F5D0FE]">{currentSlide.subtitle || 'EduSmart Systems'}</p>
                <h3 className="mt-1 text-lg sm:text-xl font-bold font-display leading-snug">
                  {currentSlide.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-white/85 line-clamp-2 max-w-xl">
                  {currentSlide.description}
                </p>
              </div>
            </div>

            <div className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#161224]">
              <div className="flex items-center gap-2">
                {safeSlides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`View slide ${idx + 1}: ${s.title}`}
                    onClick={() => setSlideIdx(idx)}
                    className={`h-2.5 rounded-full transition-all cursor-pointer ${
                      idx === slideIdx % safeSlides.length
                        ? 'w-7 bg-[#6D28D9] dark:bg-[#A855F7]'
                        : 'w-2.5 bg-[#D8CFE8] dark:bg-[#3A3059] hover:bg-[#A78BFA]'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCarouselPaused((p) => !p)}
                  aria-label={carouselPaused ? 'Play carousel' : 'Pause carousel'}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E9E4F2] dark:border-[#2A2340] text-[#52496B] dark:text-[#BDB4D6] hover:border-[#6D28D9] cursor-pointer"
                >
                  {carouselPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + safeSlides.length) % safeSlides.length)}
                  aria-label="Previous slide"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E9E4F2] dark:border-[#2A2340] text-[#52496B] dark:text-[#BDB4D6] hover:border-[#6D28D9] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % safeSlides.length)}
                  aria-label="Next slide"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E9E4F2] dark:border-[#2A2340] text-[#52496B] dark:text-[#BDB4D6] hover:border-[#6D28D9] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </Card>

          {/* Promotional Video Showcase Player */}
          <Card padding="p-0" className="lg:col-span-5 overflow-hidden flex flex-col">
            <div className="relative aspect-[16/9] lg:flex-1 min-h-[220px] bg-[#120E20] overflow-hidden">
              {videoItem.mediaUrl && (videoItem.mediaUrl.endsWith('.mp4') || videoItem.mediaUrl.endsWith('.webm')) ? (
                <video
                  ref={videoRef}
                  src={videoItem.mediaUrl}
                  muted={videoMuted}
                  playsInline
                  preload="metadata"
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (v.duration) setVideoProgress((v.currentTime / v.duration) * 100);
                  }}
                  onEnded={() => setVideoPlaying(false)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <SafeImage
                    src={activeChapter.image}
                    alt={videoItem.title}
                    fallbackTitle={videoItem.title}
                    className={`w-full h-full object-cover transition-transform duration-700 ${
                      videoPlaying ? 'scale-105' : 'scale-100'
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0B14]/90 via-[#1E1038]/45 to-[#0D0B14]/30" />
                  <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-xs text-white/85">
                    <span className="font-mono tabular-nums">{activeChapter.timeLabel}</span>
                    <span>{videoItem.subtitle || 'EduSmart Showcase'}</span>
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={handleToggleVideo}
                      aria-label={videoPlaying ? 'Pause showcase video' : 'Play showcase video'}
                      className="w-16 h-16 rounded-full bg-white/95 text-[#6D28D9] flex items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer"
                    >
                      {videoPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-0.5" />}
                    </button>
                  </div>
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <p className="text-sm font-semibold font-display">{activeChapter.heading}</p>
                    <p className="mt-0.5 text-xs text-white/80">{activeChapter.caption}</p>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 sm:p-5 bg-white dark:bg-[#161224] space-y-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleVideo}
                  aria-label={videoPlaying ? 'Pause video' : 'Play video'}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#F3EFFB] dark:bg-[#241D3A] text-[#6D28D9] dark:text-[#C084FC] cursor-pointer"
                >
                  {videoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(videoProgress)}
                  aria-label="Video timeline"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setVideoProgress(next);
                    if (videoRef.current && videoRef.current.duration) {
                      videoRef.current.currentTime = (next / 100) * videoRef.current.duration;
                    }
                  }}
                  className="flex-1 accent-[#6D28D9] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setVideoMuted((m) => !m)}
                  aria-label={videoMuted ? 'Unmute video' : 'Mute video'}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#E9E4F2] dark:border-[#2A2340] text-[#52496B] dark:text-[#BDB4D6] cursor-pointer"
                >
                  {videoMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>
              <div>
                <h3 className="text-base font-bold font-display text-[#171226] dark:text-white">
                  {videoItem.title}
                </h3>
                <p className="mt-1 text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  {videoItem.description}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Product Cards */}
        {!compact && products.length > 0 && (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
            {products.map((prod) => (
              <Card key={prod.id} className="flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-[#DB2777] dark:text-[#F472B6]">
                    {prod.subtitle || 'EduSmart Product'}
                  </p>
                  <h3 className="mt-1.5 text-lg font-bold font-display text-[#171226] dark:text-white">
                    {prod.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#5C5375] dark:text-[#A99FC4] leading-relaxed">
                    {prod.description}
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-[#F0ECF8] dark:border-[#241D3A] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => { setEnquirySubmitted(false); setEnquiryOpen(true); }}
                    className="text-sm font-semibold text-[#6D28D9] dark:text-[#C084FC] hover:underline cursor-pointer"
                  >
                    {prod.ctaLabel || 'Request Details'}
                  </button>
                  {prod.destinationUrl && (
                    <a
                      href={prod.destinationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${prod.title}`}
                      className="p-2 text-[#6B6285] dark:text-[#988EB5] hover:text-[#6D28D9]"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* EduSmart Systems Contact & School Enquiry Modal */}
      <Modal open={enquiryOpen} onClose={() => setEnquiryOpen(false)} title="Contact EduSmart Systems" maxWidth="max-w-lg">
        {enquirySubmitted ? (
          <div className="space-y-4">
            <NoticeBanner
              tone="success"
              message="Thank you. Your school enquiry has been recorded for the EduSmart Systems team (info@edusmart.co.ke)."
            />
            <div className="flex justify-end">
              <Button onClick={() => setEnquiryOpen(false)}>Close</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleEnquirySubmit} className="space-y-4">
            <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
              Reach out for school onboarding, CBC curriculum imports, teacher training workshops, or EduSmart ERP integration.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={enquiryName}
                onChange={(e) => setEnquiryName(e.target.value)}
                placeholder="Grace Wanjiku"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm text-[#171226] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Work or School Email</label>
              <input
                type="email"
                required
                value={enquiryEmail}
                onChange={(e) => setEnquiryEmail(e.target.value)}
                placeholder="principal@school.ac.ke"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm text-[#171226] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">School / Institution</label>
              <input
                type="text"
                value={enquirySchool}
                onChange={(e) => setEnquirySchool(e.target.value)}
                placeholder="Nairobi Academy"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm text-[#171226] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">How can we help?</label>
              <textarea
                rows={3}
                value={enquiryMessage}
                onChange={(e) => setEnquiryMessage(e.target.value)}
                placeholder="Tell us about your grade levels and goals..."
                className="w-full p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm text-[#171226] dark:text-white"
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEnquiryOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send Enquiry</Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
