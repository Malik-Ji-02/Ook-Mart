import { useAppContext } from '../../../app/AppContext';
import { Icon } from '../../../shared/Icon';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ShopCardsGrid } from '../components/ShopCardsGrid';

export function CustomerFavouritesPage() {
  const { saved, go } = useAppContext();
  return (
    <>
      <SectionHeading title="Your familiar favourites" sub="The local shops you keep coming back to." />
      {saved.length ? (
        <ShopCardsGrid />
      ) : (
        <div className="empty-state">
          <Icon name="heart" size={42} />
          <h2>A little space for your favourites.</h2>
          <p>Tap the heart on a shop to keep it close.</p>
          <button className="primary" onClick={() => go('Nearby shops')}>
            Discover local shops
          </button>
        </div>
      )}
    </>
  );
}
