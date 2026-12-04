const request = require("supertest");
const app = require("./src/app");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() { return request.agent(app); }
async function getCsrf(ag) { const r = await ag.get("/api/v1/auth/csrf"); return r.body.data.csrfToken; }
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function registerVerifyLogin(email) {
  const ag = agent();
  const csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({ firstName: "T", lastName: "U", email, password: "StrongPassword123!", acceptTerms: true });
  const vtoken = reg.body.data.verificationToken;
  const agv = agent();
  const csrfv = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrfv).send({ token: vtoken });
  const ag2 = agent();
  const csrf2 = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf2).send({ email, password: "StrongPassword123!" });
  console.log("login status", login.status, "token present", !!login.body.data?.accessToken);
  const csrf3 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf3).set(auth(login.body.data.accessToken)).send({ name: "Org" });
  console.log("org status", org.status, org.body.data?.organization?.id);
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, orgId: org.body.data.organization.id };
}

(async () => {
  const owner = await registerVerifyLogin("dbg2@example.com");
  const r = await owner.agent.get("/api/v1/scoring/leads?organizationId="+owner.orgId).set("Authorization","Bearer "+owner.accessToken);
  console.log("scoring status", r.status, r.body.message);
})();
