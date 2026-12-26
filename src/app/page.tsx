import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function Home() {
  const t = await getTranslations("home");

  return (
    <div className="empty-state">
      <h1>{t("title")}</h1>
      <p>{t("description")}</p>
      <Link className="button primary" href="/catalog">
        {t("openCatalog")}
      </Link>
    </div>
  );
}
