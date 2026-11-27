import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export const APP_PHOTOS = {
  heroWorkshop: '/src/assets/images/hero_shg_workshop_1795762543237.jpg',
  loginMobile: '/src/assets/images/login_entrepreneur_mobile_1795762543874.jpg',
  loginWelcomeGroup: '/src/assets/images/login_welcome_group_1795768464194.jpg',
  adminOffice: '/src/assets/images/role_admin_office_1795762544255.jpg',
  adminGovernance: '/src/assets/images/feature_admin_governance_1795767745566.jpg',
  treasurerLedger: '/src/assets/images/role_treasurer_ledger_1795762545478.jpg',
  repGroup: '/src/assets/images/role_rep_group_1795762545068.jpg',
  memberCraft: '/src/assets/images/role_member_craft_1795762545363.jpg',
  collectiveOrders: '/src/assets/images/feature_collective_orders_1795767128764.jpg',
  contributionsWeighing: '/src/assets/images/feature_contributions_weighing_1795767128970.jpg',
  confirmationsMeeting: '/src/assets/images/feature_confirmations_meeting_1795767129698.jpg',
  productionQuality: '/src/assets/images/feature_production_quality_1795767129639.jpg',
  evidenceReceipts: '/src/assets/images/feature_evidence_receipts_1795762547187.jpg',
  discrepancyReview: '/src/assets/images/feature_discrepancy_review_1795767132030.jpg',
  correctionAudit: '/src/assets/images/feature_correction_audit_1795767130348.jpg',
  settlementDiscussion: '/src/assets/images/feature_settlement_discussion_1795762546397.jpg',
  payoutsUpi: '/src/assets/images/feature_payouts_upi_1795767131512.jpg',
  voiceAssistant: '/src/assets/images/feature_voice_assistant_1795767131474.jpg',
  orderPassport: '/src/assets/images/feature_order_passport_1795767132128.jpg',
} as const;

interface PhotoBannerProps {
  src: string;
  alt: string;
  gradientOverlayClass: string;
  children?: React.ReactNode;
  className?: string;
  minHeightClass?: string;
}

export const PhotoBanner: React.FC<PhotoBannerProps> = ({
  src,
  alt,
  gradientOverlayClass,
  children,
  className = '',
  minHeightClass = 'min-h-[160px]',
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl bg-slate-900 shadow-md ring-1 ring-inset ring-white/15 ${minHeightClass} ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
      ) : (
        <div
          aria-label={alt}
          className="absolute inset-0 flex items-center justify-end bg-gradient-to-br from-indigo-900 via-purple-900 to-teal-900 p-8"
        >
          <ShieldCheck className="h-24 w-24 text-white/15" />
        </div>
      )}
      <div className={`absolute inset-0 ${gradientOverlayClass}`} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
};
