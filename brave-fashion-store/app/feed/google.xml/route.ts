import { getProducts } from "@/lib/sanity";
import { cropped } from "@/lib/sanity/image";
import { disponibilidade } from "@/components/seo/ficha-da-peca";

/**
 * Lista das peças para o Google Merchant Center (feed RSS 2.0 com os campos
 * "g:" do Google). O Merchant Center vai buscar este endereço todos os dias,
 * por isso preço, fotos e stock ficam iguais aos do site sem ninguém mexer.
 *
 * Só entram as peças que se compram no site: as listagens gratuitas do
 * Google Shopping levam a cliente ao site para comprar. Os portes e as
 * devoluções estão configurados na conta do Merchant Center.
 */

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://bravefashionbypaulavalente.com";

// Regenera de hora a hora, como o sitemap.
export const revalidate = 3600;

function xml(texto: string) {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Caracteres de controlo que o XML não aceita (aparecem ao colar texto).
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function euros(valor: number) {
  return `${valor.toFixed(2)} EUR`;
}

export async function GET() {
  const pecas = (await getProducts(500)).filter((product) => product.venderOnline);

  const itens = pecas.map((product) => {
    const url = `${siteUrl}/produtos/${product.handle}`;
    const titulo = product.title.trim();
    const preco = Number(product.priceRange.minVariantPrice.amount);
    const precoAntigo = product.originalPrice ?? 0;
    const emPromocao = precoAntigo > preco;
    const estado =
      disponibilidade(product) === "https://schema.org/InStock" ? "in_stock" : "out_of_stock";

    const fotos = (
      product.images.edges.length > 0
        ? product.images.edges.map((edge) => edge.node)
        : product.featuredImage
          ? [product.featuredImage]
          : []
    )
      .map((imagem) => cropped(imagem, 1200, 1600))
      .filter((foto): foto is string => Boolean(foto));

    const descricao =
      product.description?.trim() ||
      `${titulo} na Brave Fashion by Paula Valente, moda feminina em Paços de Ferreira.`;

    const campos = [
      `<g:id>${xml(product.id)}</g:id>`,
      `<g:title>${xml(titulo)}</g:title>`,
      `<g:description>${xml(descricao)}</g:description>`,
      `<g:link>${xml(url)}</g:link>`,
      fotos[0] ? `<g:image_link>${xml(fotos[0])}</g:image_link>` : "",
      ...fotos.slice(1, 11).map((foto) => `<g:additional_image_link>${xml(foto)}</g:additional_image_link>`),
      `<g:availability>${estado}</g:availability>`,
      // Com promoção, o Google mostra o preço antigo riscado.
      `<g:price>${euros(emPromocao ? precoAntigo : preco)}</g:price>`,
      emPromocao ? `<g:sale_price>${euros(preco)}</g:sale_price>` : "",
      `<g:condition>new</g:condition>`,
      // O Sanity não guarda marca nem código de barras das peças.
      `<g:identifier_exists>no</g:identifier_exists>`,
      // 166 = Vestuário e acessórios, na taxonomia do Google.
      `<g:google_product_category>166</g:google_product_category>`,
      product.category ? `<g:product_type>${xml(product.category)}</g:product_type>` : "",
      `<g:gender>female</g:gender>`,
      `<g:age_group>adult</g:age_group>`,
    ].filter(Boolean);

    return `<item>${campos.join("")}</item>`;
  });

  const corpo =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>` +
    `<title>Brave Fashion by Paula Valente</title>` +
    `<link>${siteUrl}</link>` +
    `<description>Peças à venda em bravefashionbypaulavalente.com</description>` +
    itens.join("\n") +
    `</channel></rss>\n`;

  return new Response(corpo, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
