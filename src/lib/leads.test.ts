import { describe, expect, it } from "vitest";
import {
  cityFromAddress,
  classifyWebsite,
  dateInDays,
  fillTemplate,
  followUpBucket,
  leadWhatsappUrl,
  whatsappDigits,
} from "./leads";

describe("classifyWebsite", () => {
  it("separates own sites from social profiles and third-party platforms", () => {
    expect(classifyWebsite(undefined)).toBe("none");
    expect(classifyWebsite("")).toBe("none");
    expect(classifyWebsite("not a url")).toBe("none");
    expect(classifyWebsite("https://www.instagram.com/padaria")).toBe("social");
    expect(classifyWebsite("https://m.facebook.com/padaria")).toBe("social");
    expect(classifyWebsite("https://linktr.ee/padaria")).toBe("social");
    expect(classifyWebsite("https://wa.me/5535999999999")).toBe("social");
    expect(classifyWebsite("https://www.ifood.com.br/delivery/x")).toBe("marketplace");
    expect(classifyWebsite("https://padaria.business.site")).toBe("marketplace");
    expect(classifyWebsite("https://padariadobairro.com.br")).toBe("own");
    // "instagram.com" dentro de outro domínio não engana a regra
    expect(classifyWebsite("https://instagram.com.golpe.net")).toBe("own");
  });
});

describe("fillTemplate", () => {
  it("fills lead fields and uses neutral words for empty ones", () => {
    const text = fillTemplate("Oi, {{responsavel}}! Vi a {{empresa}} em {{cidade}}. {{outro}}", {
      empresa: "Padaria Sol",
      cidade: "",
    });
    expect(text).toBe("Oi, tudo bem! Vi a Padaria Sol em sua cidade. {{outro}}");
  });
});

describe("phone and WhatsApp", () => {
  it("adds Brazil's country code only when it is missing", () => {
    expect(whatsappDigits("(35) 99999-1234")).toBe("5535999991234");
    expect(whatsappDigits("+55 35 3622-1234")).toBe("553536221234");
    expect(whatsappDigits("1234")).toBe("");
    expect(leadWhatsappUrl("", "oi")).toBe("");
    expect(leadWhatsappUrl("(35) 99999-1234", "Olá, tudo?")).toBe(
      "https://wa.me/5535999991234?text=Ol%C3%A1%2C%20tudo%3F",
    );
  });
});

describe("dates", () => {
  it("reads the city from a Maps address", () => {
    expect(cityFromAddress("R. Nova, 10 - Centro, Itajubá - MG, 37500-000, Brasil")).toBe(
      "Itajubá",
    );
    expect(cityFromAddress("Endereço sem cidade")).toBe("");
  });

  it("sorts follow-up dates into buckets", () => {
    const today = "2026-12-14";
    expect(followUpBucket(null, today)).toBe("none");
    expect(followUpBucket("2026-12-13", today)).toBe("overdue");
    expect(followUpBucket("2026-12-14", today)).toBe("today");
    expect(followUpBucket("2026-12-21", today)).toBe("week");
    expect(followUpBucket("2026-12-22", today)).toBe("later");
    expect(dateInDays(2, new Date(2026, 11, 30))).toBe("2027-01-01");
  });
});
