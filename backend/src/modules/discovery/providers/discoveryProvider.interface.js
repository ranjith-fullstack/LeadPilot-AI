class DiscoveryProvider {
  get name() { return 'BASE'; }
  getCapabilities() {
    return { filters: [], pagination: false, rateLimit: null, fields: [], requirements: [] };
  }
  async search(criteria) { throw new Error('not implemented'); }
  async getDetails(sourceId) { throw new Error('not implemented'); }
  async healthCheck() { return { healthy: false, message: 'not implemented' }; }
}

module.exports = DiscoveryProvider;
module.exports.DiscoveryProvider = DiscoveryProvider;
