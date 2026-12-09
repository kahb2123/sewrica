import React from 'react';
import StockTab from './admin/tabs/StockTab';

const SupplyChainDemo = () => (
  <div style={{ padding: 20 }}>
    <header style={{ margin: '0 auto 20px', maxWidth: 1400 }}>
      <h1>Supply Chain Demo</h1>
      <p>Sample data only. This demo does not load or change live records.</p>
    </header>
    <StockTab initialDemoMode lockDemoMode />
  </div>
);

export default SupplyChainDemo;
