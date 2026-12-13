import type { Product } from "@/lib/sanity/types";
import { cropped } from "@/lib/sanity/image";
import { SHIPPING, stockTotal, temVariantes } from "@/lib/shop";

/**
 * Ficha de cada peça para o Google (schema.org Product, em JSON-LD).
 *
 * Diz ao Google o preço, se a peça se pode comprar e as fotos, para a peça
 * poder aparecer na pesquisa com preço e "em stock" e entrar nas listagens
 * gratuitas do Google Shopping (Merchant Center).
 *
 * A disponibilidade segue a mesma regra do botão de compra em
 * components/product/product-details.tsx: se uma mudar, a outra também.
 */

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://bravefashionbypaulavalente.com";

/** Também usada no feed do Google Merchant Center (app/feed/google.xml). */
export function disponibilidade(product: Product) {
  const variantes = product.variantes ?? [];
  const esgotada = temVariantes(variantes) && stockTotal(variantes) <= 0;

  if (!product.available || esgotada) return "https://schema.org/OutOfStock";
  // Peça que só se vende na loja física (botão do WhatsApp em vez de compra).
  if (!product.venderOnline) return "https://schema.org/InStoreOnly";
  return "https://schema.org/InStock";
}

function portes(valor: number, deCodigo: string, ateCodigo: string) {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: valor.toFixed(2), currency: "EUR" },
    shippingDestination: {
      "@type": "DefinedRegion",
      addressCountry: "PT",
      postalCodeRange: {
        "@type": "PostalCodeRangeSpecification",
        postalCodeBegin: deCodigo, postalCodeEnd: ateCodigo },
    },
  };
}

export default function FichaDaPeca({ product }: { product: Product }) {
  const url = `${siteUrl}/produtos/${product.handle}`;
  const preco = Number(product.priceRange.minVariantPrice.amount);
  const moeda = product.priceRange.minVariantPrice.currencyCode || "EUR";
  const vendeOnline = disponibilidade(product) === "https://schema.org/InStock";

  const fotos = [
    ...product.images.edges.map((edge) => edge.node),
    ...(product.images.edges.length === 0 && product.featuredImage ? [product.featuredImage] : []),
  ]
    .map((imagem) => cropped(imagem, 1200, 1600))
    .filter((foto): foto is string => Boolean(foto))
    .slice(0, 6);

  const ficha = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#peca`,
    name: product.title.trim(),
    description:
      product.description?.trim() ||
      `${product.title.trim()} na Brave Fashion by Paula Valente, moda feminina em Paços de Ferreira.`,
    url,
    sku: product.id,
    image: fotos.length > 0 ? fotos : [`${siteUrl}/logo.jpg`],
    ...(product.category ? { category: product.category } : {}),
    offers: {
      "@type": "Offer",
      url,
      price: preco.toFixed(2),
      priceCurrency: moeda,
      availability: disponibilidade(product),
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": `${siteUrl}/#loja` },
      // Os portes só fazem sentido para peças que se compram no site. São os
      // do checkout (lib/shop.ts): no continente (códigos postais 1000–8999)
      // grátis a partir de 100 €; nas ilhas (9000–9999) sempre o mesmo valor.
      ...(vendeOnline
        ? {
            shippingDetails: [
              portes(preco >= SHIPPING.freeFrom ? 0 : SHIPPING.cost, "1000", "8999"),
              portes(SHIPPING.islands, "9000", "9999"),
            ],
          }
        : {}),
    },
  };

  return (
    <script
      type="application/ld+json"
      // O "<" é trocado para que nenhum texto da peça feche a etiqueta <script>.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(ficha).replace(/</g, "\\u003c") }}
    />
  );
}
