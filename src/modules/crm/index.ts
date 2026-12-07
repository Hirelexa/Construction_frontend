// Public API of the CRM module. The app's routes lazy-load each feature folder's own index (see
// src/app/App.tsx) so every page is its own chunk; other code imports from here.
export { BookingsModule } from './bookings'
export { CampaignModule } from './campaign'
export { DashboardPage } from './dashboard'
export { FinanceModule } from './finance'
export { InventoryModule, InventoryPage } from './inventory'
export { ChannelDetailPage, MarketingPage, PartnersModule } from './marketing'
export { OwnersModule } from './owners'
export { SalesModule } from './sales'
