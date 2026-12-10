import { bathroomSample } from './workflows/bathroom.js';

/**
 * Demo / fallback service — returns realistic pre-built responses
 * for Indian freelancer scenarios when AI models are unavailable.
 */

// ---------------------------------------------------------------------------
// Transcription demos
// ---------------------------------------------------------------------------

const DEMO_TRANSCRIPTS = {
  'en-IN': `Hi, I need an e-commerce website for my textile business in Bengaluru. 
I want customers to browse sarees and kurtas, filter by fabric type, colour, and price range. 
They should be able to add items to cart, apply coupon codes, and pay using UPI, credit card, or cash on delivery. 
I also need an admin panel to manage inventory, track orders, and generate GST invoices. 
The website should work well on mobile since most of my customers use phones. 
My budget is around 2.5 to 3 lakhs and I want it done in about 6 weeks. 
Oh, and I want WhatsApp integration for order notifications.`,

  'hi-IN': `Namaste, mujhe apni textile business ke liye ek e-commerce website chahiye Bengaluru mein.
Main chahta hoon ki customers sarees aur kurtas browse kar sakein, fabric type, colour aur price range se filter kar sakein.
Unhe cart mein items add karne chahiye, coupon codes apply karne chahiye, aur UPI, credit card ya cash on delivery se pay karna chahiye.
Mujhe ek admin panel bhi chahiye inventory manage karne ke liye, orders track karne ke liye, aur GST invoices generate karne ke liye.
Website mobile pe achhe se kaam kare kyunki mere zyada customers phone use karte hain.
Budget lagbhag 2.5 se 3 lakh hai aur mujhe ye 6 hafton mein chahiye.
Aur haan, WhatsApp integration bhi chahiye order notifications ke liye.`,

  'kn-IN': `Namaskara, nanage Bengaluru nalli nanna textile business ge ondu e-commerce website beku.
Customers sarees mattu kurtas browse maadbekku, fabric type, colour, mattu price range inda filter maadbekku.
Avaru cart ge items add maadbekku, coupon codes apply maadbekku, mattu UPI, credit card athava cash on delivery inda pay maadbekku.
Nanage ondu admin panel beku inventory manage maadoke, orders track maadoke, mattu GST invoices generate maadoke.
Website mobile nalli chennaagi kelas maadbekku yaakandre nanna hechchu customers phones use maadtaare.
Budget sumaru 2.5 inda 3 lakhs mattu nanage idu 6 weeks nalli beku.
Mattu WhatsApp integration beku order notifications ge.`,
};

const DEMO_CHANGE_TRANSCRIPTS = {
  'en-IN': `We now want a multi-vendor marketplace with separate seller dashboards, customer product reviews and ratings, and faster mobile performance.`,
  'hi-IN': `Ab humein ek multi-vendor marketplace chahiye jisme alag seller dashboards hon, customer product reviews aur ratings hon, aur mobile performance bhi fast ho.`,
  'kn-IN': `Eega namage separate seller dashboards iro multi-vendor marketplace beku, customer product reviews mattu ratings beku, mattu mobile performance fast aagirabeku.`,
};

export function getDemoTranscription(language = 'en-IN', context = 'initial') {
  if (context === 'renovation-quote') {
    return { text: bathroomSample, language: 'en-IN', notice: 'Demo sample. Replace it with your own site notes or explore the checklist.' };
  }
  const source = context === 'change_request' ? DEMO_CHANGE_TRANSCRIPTS : DEMO_TRANSCRIPTS;
  const key = Object.keys(source).find((k) => language.startsWith(k.split('-')[0])) || 'en-IN';
  return {
    text: source[key],
    language: key,
    confidence: 0.92,
  };
}

// ---------------------------------------------------------------------------
// Requirement extraction
// ---------------------------------------------------------------------------

export function getDemoExtraction(_transcript) {
  return {
    project_name: 'ShopKart E-Commerce Platform',
    objectives: [
      'Build a responsive e-commerce website for a textile business in Bengaluru',
      'Enable customers to browse, filter, and purchase sarees and kurtas online',
      'Provide admin tools for inventory, order management, and GST compliance',
    ],
    features: [
      { name: 'Product Catalogue', description: 'Browse sarees and kurtas with images, descriptions, and pricing', priority: 'high' },
      { name: 'Advanced Filtering', description: 'Filter products by fabric type, colour, price range, and category', priority: 'high' },
      { name: 'Shopping Cart', description: 'Add/remove items, adjust quantities, view subtotals', priority: 'high' },
      { name: 'Coupon System', description: 'Apply promotional coupon codes for discounts', priority: 'medium' },
      { name: 'Payment Gateway', description: 'UPI, credit card, and cash on delivery payment options', priority: 'high' },
      { name: 'Admin Panel', description: 'Manage inventory, add/edit products, update stock levels', priority: 'high' },
      { name: 'Order Tracking', description: 'Track order status from placement to delivery', priority: 'high' },
      { name: 'GST Invoice Generation', description: 'Auto-generate GST-compliant invoices for every order', priority: 'high' },
      { name: 'Mobile Responsive Design', description: 'Optimised for mobile-first experience', priority: 'high' },
      { name: 'WhatsApp Notifications', description: 'Order confirmations and status updates via WhatsApp', priority: 'medium' },
    ],
    constraints: {
      budget: '₹2.5 – 3 lakhs',
      timeline: '6 weeks',
      technical: ['Mobile-first design', 'UPI payment integration', 'GST compliance'],
    },
    missing_info: [
      'Number of products/SKUs to be listed initially',
      'Preferred technology stack or hosting provider',
      'Need for multi-language support on the storefront',
      'Specific shipping/logistics integration requirements',
      'Whether user accounts and wish-lists are needed',
    ],
    follow_up_question:
      'How many products are you planning to list initially, and do you need customer accounts with features like wishlists and order history?',
  };
}

// ---------------------------------------------------------------------------
// Follow-up / clarification
// ---------------------------------------------------------------------------

export function getDemoFollowUp(_context) {
  const questions = [
    'Do you need customer registration and login, or should checkout be guest-only?',
    'Will you need multi-language support on the storefront — for example, Kannada and English?',
    'Do you have a preferred hosting provider, or should I recommend one?',
    'Should the admin panel support multiple admin users with different roles?',
    'Do you need integration with any specific shipping or logistics provider like Delhivery or Shiprocket?',
  ];
  const idx = Math.floor(Math.random() * questions.length);
  return {
    question: questions[idx],
    topics_covered: ['product catalogue', 'payments', 'admin panel'],
    topics_remaining: ['user accounts', 'hosting', 'shipping', 'multi-language'],
  };
}

// ---------------------------------------------------------------------------
// Scope generation
// ---------------------------------------------------------------------------

export function getDemoScope(_requirements) {
  return {
    project_overview:
      'Development of a mobile-responsive e-commerce platform for a Bengaluru-based textile business, enabling online sales of sarees and kurtas with integrated payments, inventory management, and GST compliance.',
    objectives: [
      'Launch a production-ready e-commerce storefront within 6 weeks',
      'Support UPI, credit card, and COD payments',
      'Provide admin tools for inventory, orders, and GST invoicing',
      'Deliver a mobile-first experience for the target customer base',
    ],
    functional_requirements: [
      {
        id: 'FR-001',
        title: 'Product Catalogue',
        description: 'Display products with images, descriptions, pricing, and stock status.',
        acceptance_criteria: [
          'Products display with at least 3 images each',
          'Products show fabric type, colour, and size options',
          'Out-of-stock items are visibly marked',
        ],
      },
      {
        id: 'FR-002',
        title: 'Search & Filtering',
        description: 'Allow customers to filter and search products.',
        acceptance_criteria: [
          'Filter by fabric type, colour, price range',
          'Full-text search returns results within 500ms',
          'Filters can be combined',
        ],
      },
      {
        id: 'FR-003',
        title: 'Shopping Cart & Checkout',
        description: 'Manage cart items and complete purchases.',
        acceptance_criteria: [
          'Add, remove, change quantity in cart',
          'Cart persists across browser sessions',
          'Checkout collects shipping address and contact',
        ],
      },
      {
        id: 'FR-004',
        title: 'Payment Integration',
        description: 'Process payments via UPI, cards, and COD.',
        acceptance_criteria: [
          'Razorpay/PayU gateway integrated',
          'UPI intent and QR code payment supported',
          'COD option available with ₹50 convenience fee (configurable)',
        ],
      },
      {
        id: 'FR-005',
        title: 'Admin Panel',
        description: 'Backend dashboard for business management.',
        acceptance_criteria: [
          'CRUD operations for products with bulk upload',
          'Order list with status update workflow',
          'Dashboard shows daily/weekly/monthly sales',
        ],
      },
      {
        id: 'FR-006',
        title: 'GST Invoicing',
        description: 'Auto-generate GST-compliant invoices.',
        acceptance_criteria: [
          'Invoice includes GSTIN, HSN codes, tax breakdown',
          'PDF invoice downloadable by customer and admin',
          'Sequential invoice numbering',
        ],
      },
      {
        id: 'FR-007',
        title: 'WhatsApp Notifications',
        description: 'Send order updates via WhatsApp Business API.',
        acceptance_criteria: [
          'Order confirmation sent on successful payment',
          'Shipping update sent when status changes',
          'Delivery confirmation sent',
        ],
      },
      {
        id: 'FR-008',
        title: 'Mobile Responsive Design',
        description: 'Optimise UI for mobile devices.',
        acceptance_criteria: [
          'Lighthouse mobile score ≥ 90',
          'Touch-friendly UI elements',
          'Fast load on 3G connections (< 3s FCP)',
        ],
      },
    ],
    deliverables: [
      'Responsive e-commerce frontend (React/Next.js)',
      'Backend API with database',
      'Admin dashboard',
      'Payment gateway integration',
      'WhatsApp notification setup',
      'Deployment to production hosting',
      'Source code with documentation',
    ],
    exclusions: [
      'Mobile native apps (iOS/Android)',
      'Content creation (product photography, descriptions)',
      'Ongoing marketing or SEO services',
      'Custom ERP integration',
      'Multi-vendor marketplace functionality',
    ],
    assumptions: [
      'Client will provide product images and descriptions',
      'Client has an active GSTIN for invoicing',
      'WhatsApp Business API access will be arranged by client',
      'Hosting costs are separate from the development budget',
    ],
    technical_dependencies: [
      'Razorpay or PayU merchant account',
      'WhatsApp Business API provider (e.g., Gupshup, Twilio)',
      'Cloud hosting (AWS/Vercel/DigitalOcean)',
      'Domain name and SSL certificate',
    ],
    timeline: {
      total_weeks: 6,
      phases: [
        { name: 'Discovery & Design', duration: '1 week', deliverables: ['Wireframes', 'Tech stack finalisation', 'Database schema'] },
        { name: 'Core Development', duration: '2 weeks', deliverables: ['Product catalogue', 'Cart & checkout', 'User auth'] },
        { name: 'Payments & Admin', duration: '1.5 weeks', deliverables: ['Payment integration', 'Admin panel', 'GST invoicing'] },
        { name: 'Integrations & Polish', duration: '1 week', deliverables: ['WhatsApp notifications', 'Mobile optimisation', 'Performance tuning'] },
        { name: 'Testing & Launch', duration: '0.5 weeks', deliverables: ['QA testing', 'Deployment', 'Client training'] },
      ],
    },
    budget: {
      total: '₹2.5 – 3 lakhs (proposed)',
      breakdown: [
        { item: 'UI/UX Design', estimate: '₹30,000 – 40,000' },
        { item: 'Frontend Development', estimate: '₹60,000 – 70,000' },
        { item: 'Backend & API', estimate: '₹50,000 – 60,000' },
        { item: 'Payment Integration', estimate: '₹20,000 – 25,000' },
        { item: 'Admin Panel', estimate: '₹30,000 – 35,000' },
        { item: 'WhatsApp Integration', estimate: '₹15,000 – 20,000' },
        { item: 'Testing & Deployment', estimate: '₹20,000 – 25,000' },
      ],
      assumptions: 'Estimates are indicative and may vary based on final requirements. Hosting, domain, and third-party API costs are not included.',
    },
    acceptance_criteria: [
      'All functional requirements pass acceptance testing',
      'Mobile Lighthouse score ≥ 90',
      'Payment flow works end-to-end in production',
      'Admin can manage full product lifecycle',
      'GST invoices generated correctly',
    ],
    pending_questions: [
      'Exact number of initial product SKUs?',
      'Need for customer accounts and wish-lists?',
      'Multi-language storefront requirement?',
      'Preferred hosting provider and budget for recurring costs?',
    ],
  };
}

// ---------------------------------------------------------------------------
// Scope creep comparison
// ---------------------------------------------------------------------------

export function getDemoComparison(newRequest = '', _scope) {
  const lower = String(newRequest).toLowerCase();
  const isConflict =
    lower.includes('conflict') ||
    lower.includes('without gst') ||
    lower.includes('remove gst') ||
    lower.includes('skip upi') ||
    lower.includes('1 week') ||
    lower.includes('free of cost');

  if (isConflict) {
    return {
      classifications: [
        {
          aspect: 'Contradicts approved baseline constraint or deliverable',
          classification: 'conflict',
          explanation:
            'This request directly conflicts with an agreed requirement or timeline/budget constraint in the approved v1 baseline.',
          original_scope_reference: 'FR-004 (Payment Integration) / FR-006 (GST Invoicing) / Timeline',
          impact: 'high',
        },
      ],
      overall_assessment:
        'CONFLICT detected: accepting this request contradicts existing approved deliverables or delivery constraints and requires an explicit scope trade-off.',
      change_request: {
        new_requirements: [newRequest.trim() || 'Resolve conflicting baseline requirement'],
        reason_for_change: 'Client request contradicts an existing approved baseline constraint.',
        additional_work: 'Re-baseline affected deliverables and update acceptance criteria.',
        technical_dependencies: ['Stakeholder sign-off on baseline trade-off'],
        estimated_additional_timeline: '1–2 weeks (pending conflict resolution)',
        proposed_additional_budget: 'TBD (pending conflict resolution)',
        assumptions: ['Existing approved deliverable must be explicitly superseded or retained.'],
        confidence_level: 'high',
      },
    };
  }

  const isInScopeOnly =
    (lower.includes('upi') || lower.includes('gst') || lower.includes('coupon') || lower.includes('whatsapp')) &&
    !lower.includes('multi-vendor') &&
    !lower.includes('marketplace') &&
    !lower.includes('seller dashboard') &&
    !lower.includes('review');

  if (isInScopeOnly) {
    return {
      classifications: [
        {
          aspect: 'UPI, GST Invoicing & Order Notifications',
          classification: 'already_included',
          explanation:
            'UPI payments, automated GST invoice generation, and WhatsApp order notifications are already included in the approved v1 baseline.',
          original_scope_reference: 'FR-003 (Checkout), FR-005 (GST Invoices), FR-007 (WhatsApp)',
          impact: 'low',
        },
      ],
      overall_assessment:
        'Good news: this request is already covered under your approved v1 scope baseline. No additional budget or timeline is required.',
      change_request: {
        new_requirements: [],
        reason_for_change: 'Clarification of existing in-scope deliverables.',
        additional_work: 'None — covered by existing v1 functional requirements.',
        technical_dependencies: [],
        estimated_additional_timeline: '0 days (already in scope)',
        proposed_additional_budget: '₹0 (no additional cost)',
        assumptions: ['Uses the same payment gateway and WhatsApp Business API already scoped in v1.'],
        confidence_level: 'high',
      },
    };
  }

  return {
    classifications: [
      {
        aspect: 'Multi-vendor marketplace',
        classification: 'outside_scope',
        explanation:
          'The approved scope explicitly excludes multi-vendor marketplace functionality. Adding vendor onboarding, separate dashboards, and commission management is a significant addition.',
        original_scope_reference: 'Exclusions: "Multi-vendor marketplace functionality"',
        impact: 'high',
      },
      {
        aspect: 'Product reviews and ratings',
        classification: 'outside_scope',
        explanation: 'Customer reviews and ratings were not part of the original requirements or scope document.',
        original_scope_reference: 'Not referenced in functional requirements FR-001 through FR-008',
        impact: 'medium',
      },
      {
        aspect: 'Improved mobile performance',
        classification: 'already_included',
        explanation: 'Mobile optimisation is covered under FR-008 with a Lighthouse target ≥ 90.',
        original_scope_reference: 'FR-008: Mobile Responsive Design',
        impact: 'low',
      },
    ],
    overall_assessment:
      'The request contains two items outside the approved scope (multi-vendor marketplace and product reviews) and one item already included (mobile performance). The out-of-scope items would require significant additional development effort.',
    change_request: {
      new_requirements: [
        'Multi-vendor marketplace with vendor registration, product management, and commission system',
        'Customer reviews and ratings system with moderation',
      ],
      reason_for_change: 'Client wants to expand from single-store to marketplace model and add social proof features.',
      additional_work:
        'Vendor onboarding flow, separate vendor dashboards, commission calculation engine, review/rating UI with moderation queue.',
      technical_dependencies: [
        'Vendor authentication and role-based access',
        'Commission payment disbursement system',
        'Review moderation workflow',
      ],
      estimated_additional_timeline: '3–4 weeks',
      proposed_additional_budget: '₹1.5 – 2 lakhs (proposed estimate)',
      assumptions: [
        'Vendor onboarding is self-service with admin approval',
        'Commission rates are configurable per vendor or category',
        'Reviews require admin moderation before publishing',
      ],
      confidence_level: 'medium',
    },
  };
}
