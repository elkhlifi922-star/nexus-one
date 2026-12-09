/**
 * Ready-made agents the owner picks from.
 *
 * This module is read by the interface, so it holds only what the owner sees.
 * What each agent is told lives in agents.server.js.
 */
export const AGENTS = [
  {
    key: "researcher",
    name: "Researcher",
    icon: "search",
    tagline: "Market, competitors and pricing — what you need before deciding.",
    starters: [
      "Who are my main competitors and what do they charge?",
      "What do customers complain about in my niche?",
      "Give me 5 positioning angles I could own.",
    ],
  },
  {
    key: "writer",
    name: "Writer",
    icon: "pen",
    tagline: "Finished copy for your pages, products and emails.",
    starters: [
      "Write a homepage headline and subheading for my business.",
      "Rewrite my product descriptions in a warmer tone.",
      "Draft a launch email for my new offer.",
    ],
  },
  {
    key: "analyst",
    name: "Analyst",
    icon: "chart",
    tagline: "An honest review of your project and your numbers.",
    starters: [
      "Review my site and tell me what blocks people from buying.",
      "What should I fix first this week?",
      "Turn my numbers into one clear summary.",
    ],
  },
];

export function getAgent(key) {
  return AGENTS.find((agent) => agent.key === key) ?? null;
}