/**
 * Lead matching rules.
 *
 * Strong intent phrases can match by themselves. Weaker signals such as a tech
 * stack or budget need enough supporting context to avoid noisy notifications.
 */

const STRONG_INTENT_PATTERNS = [
  /\b(looking for|need|need a|need an|want|want to hire|hiring|hire)\s+(a\s+)?(developer|dev|freelancer|agency|team|consultant|programmer|engineer)\b/i,
  /\b(looking for|need|hiring|hire)\s+(react|next\.?js|node\.?js|python|django|laravel|php|wordpress|shopify|flutter|react native|android|ios|full.?stack|frontend|backend)\s+(developer|dev|engineer|expert)\b/i,
  /\b(need|want|looking for someone to|can someone|anyone can|who can)\s+(build|create|develop|make|design|fix|integrate|automate|scrape)\b/i,
  /\b(build|create|develop|make)\s+(me\s+)?(a\s+)?(website|web app|mobile app|app|mvp|dashboard|landing page|saas|crm|bot|telegram bot|scraper|automation)\b/i,
  /\b(need|want)\s+(a\s+)?(website|web app|mobile app|app|mvp|dashboard|landing page|saas|crm|bot|telegram bot|scraper|automation)\b/i,
  /\b(project available|paid project|client needs|urgent requirement|requirement for|freelance project|contract work)\b/i,
];

const SUPPORTING_PATTERNS = [
  /\b(budget|paid|payment|pay|rate|hourly|fixed price|usd|inr|\$|₹)\b/i,
  /\b(urgent|asap|today|tomorrow|this week|immediately|quickly)\b/i,
  /\b(startup|founder|client|business|company|agency|product|mvp|saas)\b/i,
  /\b(react|next\.?js|node\.?js|express|typescript|javascript|python|django|flask|fastapi|php|laravel|wordpress|shopify|flutter|react native|android|ios|swift|kotlin|postgres|mongodb|supabase|firebase|aws|stripe|razorpay|telegram bot|api|ai|openai|chatgpt|automation|scraping)\b/i,
  /\b(dm|inbox|contact me|ping me|send portfolio|share portfolio|interested devs|available devs)\b/i,
];

const NEGATIVE_PATTERNS = [
  /\b(i am|i'm|im)\s+(a\s+)?(developer|freelancer|designer|student|fresher)\b/i,
  /\b(available for work|looking for job|need job|hire me|my portfolio|my resume|cv|internship|open to work)\b/i,
  /\b(i can build|we can build|we provide|our services|agency here|dm me for services)\b/i,
  /\b(course|training|bootcamp|webinar|tutorial|youtube channel)\b/i,
];

export const LEAD_KEYWORDS = [
  "looking for developer",
  "need developer",
  "hiring developer",
  "hire developer",
  "looking for freelancer",
  "need freelancer",
  "need website",
  "build website",
  "need app",
  "build app",
  "need mvp",
  "paid project",
  "urgent requirement",
];

export type LeadMatch = {
  isLead: boolean;
  score: number;
  matchedSignals: string[];
};

export function getLeadMatch(text: string): LeadMatch {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length < 8) {
    return { isLead: false, score: 0, matchedSignals: [] };
  }

  if (NEGATIVE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { isLead: false, score: -5, matchedSignals: ["negative"] };
  }

  const matchedSignals: string[] = [];
  let score = 0;

  for (const pattern of STRONG_INTENT_PATTERNS) {
    if (!pattern.test(normalized)) continue;
    score += 3;
    matchedSignals.push(pattern.source);
  }

  for (const pattern of SUPPORTING_PATTERNS) {
    if (!pattern.test(normalized)) continue;
    score += 1;
    matchedSignals.push(pattern.source);
  }

  return {
    isLead: score >= 3,
    score,
    matchedSignals: matchedSignals.slice(0, 5),
  };
}

export function isLeadMessage(text: string): boolean {
  return getLeadMatch(text).isLead;
}
