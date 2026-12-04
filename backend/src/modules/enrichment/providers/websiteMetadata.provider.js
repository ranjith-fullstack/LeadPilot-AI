const { collectWebsiteIntelligence } = require("../services/websiteFetch.service");

class WebsiteMetadataProvider {
  constructor({ fetcher } = {}) {
    this.fetcher = fetcher;
  }

  get name() {
    return "WEBSITE_METADATA";
  }

  async collect(url) {
    return collectWebsiteIntelligence(url, { fetcher: this.fetcher });
  }
}

module.exports = WebsiteMetadataProvider;
module.exports.WebsiteMetadataProvider = WebsiteMetadataProvider;
