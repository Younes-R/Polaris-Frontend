import Link from "next/link";

export default function Home() {
  return (
    <div className="empty-state">
      <h1>Polaris Lab Inventory</h1>
      <p>Browse available equipment and materials in the lab catalog.</p>
      <Link className="button primary" href="/catalog">
        Open catalog
      </Link>
    </div>
  );
}
