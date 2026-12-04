/**
 * Sample data for Module 09 - AI Lead Scoring.
 *
 * Usage:
 *   ORGANIZATION_ID=<uuid> USER_ID=<uuid> node scripts/seedScoringSample.js
 *
 * The script creates a small, varied set of leads and scores them with the
 * deterministic rule engine. It never calls Ollama.
 */
const prisma = require("../src/lib/prisma");
const scoringService = require("../src/modules/scoring/scoring.service");

const ORGANIZATION_ID = process.env.ORGANIZATION_ID;
const USER_ID = process.env.USER_ID || null;

const SAMPLE_LEADS = [
  {
    companyName: "Acme Analytics",
    industry: "SaaS",
    companySize: "51-200",
    email: "ceo@acme-analytics.com",
    website: "https://acme-analytics.com",
    country: "United States",
    city: "Austin",
    jobTitle: "CEO",
    companyDescription: "We are growing fast and hiring across engineering and sales.",
    metaDescription: "Cloud analytics platform for revenue teams.",
    websiteTitle: "Acme Analytics",
  },
  {
    companyName: "Beta Health",
    industry: "Healthcare",
    companySize: "11-50",
    email: "info@betahealth.com",
    website: "https://betahealth.com",
    country: "Canada",
    city: "Toronto",
    jobTitle: "Operations Manager",
    companyDescription: "Mid-sized healthcare provider modernising patient intake.",
  },
  {
    companyName: "Gamma Retail",
    industry: "Retail",
    companySize: "1-10",
    email: "hello@gammaretail.com",
    website: "http://gammaretail.com",
    country: "United Kingdom",
    jobTitle: "Founder",
    companyDescription: "Small independent retailer.",
  },
  {
    companyName: "Delta Logistics",
    industry: "Logistics",
    companySize: "501-1000",
    email: "sales@deltalogistics.com",
    website: "https://deltalogistics.com",
    country: "Germany",
    city: "Berlin",
    jobTitle: "Head of Sales",
    companyDescription: "Large logistics operator expanding into new markets.",
  },
  {
    companyName: "Epsilon Unknown",
  },
];

async function main() {
  if (!ORGANIZATION_ID) {
    throw new Error("ORGANIZATION_ID is required");
  }

  const org = await prisma.organization.findUnique({ where: { id: ORGANIZATION_ID } });
  if (!org) throw new Error("Organization not found");

  for (const sample of SAMPLE_LEADS) {
    const lead = await prisma.lead.create({
      data: {
        organizationId: ORGANIZATION_ID,
        companyName: sample.companyName,
        firstName: sample.firstName || null,
        lastName: sample.lastName || null,
        fullName: sample.fullName || null,
        jobTitle: sample.jobTitle || null,
        email: sample.email || null,
        website: sample.website || null,
        domain: sample.website ? new URL(sample.website).hostname.replace(/^www\./, "") : null,
        industry: sample.industry || null,
        companySize: sample.companySize || null,
        country: sample.country || null,
        city: sample.city || null,
        companyDescription: sample.companyDescription || null,
        metaDescription: sample.metaDescription || null,
        websiteTitle: sample.websiteTitle || null,
        source: "SAMPLE",
        status: "NEW",
        ownerId: USER_ID,
      },
    });

    try {
      await scoringService.scoreLead({
        organizationId: ORGANIZATION_ID,
        leadId: lead.id,
        actorId: USER_ID,
        useAi: false,
        force: true,
        reason: "SAMPLE_SEED",
      });
      console.log(`Scored ${lead.companyName}`);
    } catch (error) {
      console.error(`Failed to score ${lead.companyName}: ${error.message}`);
    }
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
    console.log("Sample scoring data created.");
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
