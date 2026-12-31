// Países para formulários: nome em português (Intl), DDI e bandeira (public/bandeiras/XX.svg).

const DDI: Record<string, string> = {
  AF:"93",AL:"355",DZ:"213",AS:"1",AD:"376",AO:"244",AI:"1",AG:"1",AR:"54",AM:"374",AW:"297",AU:"61",AT:"43",AZ:"994",
  BS:"1",BH:"973",BD:"880",BB:"1",BY:"375",BE:"32",BZ:"501",BJ:"229",BM:"1",BT:"975",BO:"591",BA:"387",BW:"267",BR:"55",
  BN:"673",BG:"359",BF:"226",BI:"257",CV:"238",KH:"855",CM:"237",CA:"1",KY:"1",CF:"236",TD:"235",CL:"56",CN:"86",CO:"57",
  KM:"269",CG:"242",CD:"243",CR:"506",CI:"225",HR:"385",CU:"53",CW:"599",CY:"357",CZ:"420",DK:"45",DJ:"253",DM:"1",DO:"1",
  EC:"593",EG:"20",SV:"503",GQ:"240",ER:"291",EE:"372",SZ:"268",ET:"251",FJ:"679",FI:"358",FR:"33",GF:"594",PF:"689",
  GA:"241",GM:"220",GE:"995",DE:"49",GH:"233",GI:"350",GR:"30",GL:"299",GD:"1",GP:"590",GU:"1",GT:"502",GN:"224",GW:"245",
  GY:"592",HT:"509",HN:"504",HK:"852",HU:"36",IS:"354",IN:"91",ID:"62",IR:"98",IQ:"964",IE:"353",IL:"972",IT:"39",JM:"1",
  JP:"81",JO:"962",KZ:"7",KE:"254",KI:"686",KP:"850",KR:"82",XK:"383",KW:"965",KG:"996",LA:"856",LV:"371",LB:"961",LS:"266",
  LR:"231",LY:"218",LI:"423",LT:"370",LU:"352",MO:"853",MG:"261",MW:"265",MY:"60",MV:"960",ML:"223",MT:"356",MH:"692",
  MQ:"596",MR:"222",MU:"230",YT:"262",MX:"52",FM:"691",MD:"373",MC:"377",MN:"976",ME:"382",MS:"1",MA:"212",MZ:"258",MM:"95",
  NA:"264",NR:"674",NP:"977",NL:"31",NC:"687",NZ:"64",NI:"505",NE:"227",NG:"234",MK:"389",NO:"47",OM:"968",PK:"92",PW:"680",
  PS:"970",PA:"507",PG:"675",PY:"595",PE:"51",PH:"63",PL:"48",PT:"351",PR:"1",QA:"974",RE:"262",RO:"40",RU:"7",RW:"250",
  KN:"1",LC:"1",VC:"1",WS:"685",SM:"378",ST:"239",SA:"966",SN:"221",RS:"381",SC:"248",SL:"232",SG:"65",SX:"1",SK:"421",
  SI:"386",SB:"677",SO:"252",ZA:"27",SS:"211",ES:"34",LK:"94",SD:"249",SR:"597",SE:"46",CH:"41",SY:"963",TW:"886",TJ:"992",
  TZ:"255",TH:"66",TL:"670",TG:"228",TO:"676",TT:"1",TN:"216",TR:"90",TM:"993",TC:"1",TV:"688",UG:"256",UA:"380",AE:"971",
  GB:"44",US:"1",UY:"598",UZ:"998",VU:"678",VA:"39",VE:"58",VN:"84",VG:"1",VI:"1",YE:"967",ZM:"260",ZW:"263",
};

export type Pais = { codigo: string; nome: string; ddi: string };

/** Países sugeridos por padrão quando a agenda não escolheu os seus. */
export const PAISES_PADRAO = ["BR", "PT", "US"];

let nomes: Intl.DisplayNames | null = null;
export function nomeDoPais(codigo: string): string {
  try { nomes ??= new Intl.DisplayNames(["pt-BR"], { type: "region" }); return nomes.of(codigo) ?? codigo; } catch { return codigo; }
}

let cache: Pais[] | null = null;
/** Todos os países, em ordem alfabética pelo nome em português. */
export function todosOsPaises(): Pais[] {
  cache ??= Object.entries(DDI).map(([codigo, ddi]) => ({ codigo, ddi, nome: nomeDoPais(codigo) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return cache;
}

export function paisPorCodigo(codigo: string | null | undefined): Pais | null {
  if (!codigo) return null;
  const c = codigo.toUpperCase();
  return DDI[c] ? { codigo: c, ddi: DDI[c], nome: nomeDoPais(c) } : null;
}

/** Sugeridos primeiro (na ordem escolhida), depois o resto. */
export function paisesComSugeridos(sugeridos: string[] | null | undefined): { sugeridos: Pais[]; outros: Pais[] } {
  const lista = (sugeridos?.length ? sugeridos : PAISES_PADRAO).map(paisPorCodigo).filter((p): p is Pais => !!p);
  const set = new Set(lista.map((p) => p.codigo));
  return { sugeridos: lista, outros: todosOsPaises().filter((p) => !set.has(p.codigo)) };
}

export const bandeira = (codigo: string) => `/bandeiras/${codigo.toUpperCase()}.svg`;

/** País provável do visitante pelo idioma do navegador (pt-PT → PT). */
export function paisDoNavegador(): string | null {
  try {
    for (const l of navigator.languages ?? [navigator.language]) {
      const m = l.match(/-([A-Za-z]{2})$/);
      if (m && DDI[m[1].toUpperCase()]) return m[1].toUpperCase();
    }
  } catch { /* sem navegador */ }
  return null;
}
