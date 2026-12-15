import { money } from '../format.js';

// One sealed box in a grid. Used by both the shop's Boxes tab and customers.
export default function BoxTile({ box, onClick, showHidden }) {
  const details = [box.year, box.brand, box.product_type].filter(Boolean).join(' · ');
  return (
    <button className="tile" onClick={onClick}>
      <div className="tile-photo box">
        {box.photo_url ? <img src={box.photo_url} alt={box.name} loading="lazy" /> : <span>No photo</span>}
        {showHidden && !box.visible && <span className="pc-tag">Hidden</span>}
        {box.quantity === 0 && <span className="pc-tag sold">Sold out</span>}
      </div>
      <div className="tile-body">
        <strong>{box.name}</strong>
        {details && <span className="muted">{details}</span>}
        <div className="tile-foot">
          <span className="price">{money(box.price)}</span>
          {box.quantity > 0 && <span className="muted small">{box.quantity} in stock</span>}
        </div>
      </div>
    </button>
  );
}
