import type { ProblemType } from "../src/types"

interface Locale {
  title: string
  description: string
  heading: string
  intro: string[]
  curriculum: string
  topic: string
  studio: string
  languages: string
  families: Record<ProblemType, string>
}

export const locales = {
  es: {
    title: "Sistema Diédrico y Geometría Descriptiva | monGD",
    description: "Practica el sistema diédrico con ejercicios interactivos de verdadera magnitud, abatimientos, intersecciones, secciones cónicas y sombras.",
    heading: "Sistema Diédrico y Geometría Descriptiva",
    intro: [
      "En el sistema diédrico, la planta y el alzado de cada punto se relacionan mediante una proyectante perpendicular a la línea de tierra. Desplaza un extremo en el dibujo y despliega los planos para comprobar cómo cambian su cota y su alejamiento.",
      "Sigue los abatimientos para recuperar la verdadera magnitud de una figura oblicua. Después aplica las trazas y los planos auxiliares a la intersección de recta y cono, las secciones cónicas y la construcción de sombras arrojadas.",
    ],
    curriculum: "Ejercicios por tema", topic: "Método (en inglés)", studio: "Abrir el estudio", languages: "Guías en otros idiomas",
    families: {
      LineStudy: "Trazas y verdadera magnitud de una recta", LinePlane: "Intersección de recta y plano",
      PlanePlane: "Intersección de dos planos", PointPlane: "Distancia de un punto a un plano",
      TrueShape: "Abatimientos y verdadera magnitud", SkewDistance: "Distancia entre rectas que se cruzan",
      SurfaceSection: "Secciones cónicas y cortes de sólidos", CastShadow: "Sombras arrojadas",
      LineSolid: "Intersección de recta y cono y otros sólidos", Sandbox: "Taller de construcciones libres",
    },
  },
  pt: {
    title: "Geometria Descritiva e Método de Monge | monGD",
    description: "Pratica o método de Monge com exercícios interativos de rebatimento, verdadeira grandeza, interseções, secções cónicas e sombras.",
    heading: "Geometria Descritiva e Método de Monge",
    intro: [
      "No método de Monge, as projeções horizontal e frontal de um ponto ficam na mesma linha de chamada, perpendicular ao eixo x. Arrasta uma projeção e abre os planos para relacionar a cota e o afastamento com a posição do ponto no espaço.",
      "Usa o rebatimento sobre um traço do plano para obter a verdadeira grandeza de uma figura. Explora ainda a interseção de reta e cone, o efeito da inclinação nas secções cónicas e a passagem das sombras de um plano de projeção para o outro.",
    ],
    curriculum: "Exercícios por tema", topic: "Método (em inglês)", studio: "Abrir o estúdio", languages: "Guias noutros idiomas",
    families: {
      LineStudy: "Traços e verdadeira grandeza de uma reta", LinePlane: "Interseção de reta e plano",
      PlanePlane: "Interseção de dois planos", PointPlane: "Distância de um ponto a um plano",
      TrueShape: "Rebatimento e verdadeira grandeza", SkewDistance: "Distância entre retas enviesadas",
      SurfaceSection: "Secções cónicas e secções de sólidos", CastShadow: "Sombras projetadas",
      LineSolid: "Interseção de reta e cone e de reta com outros sólidos", Sandbox: "Oficina de construções livres",
    },
  },
  fr: {
    title: "Géométrie Descriptive et Méthode de Monge | monGD",
    description: "Travaillez sur l’épure de Monge avec des exercices interactifs de rabattement, vraie grandeur, intersections, sections coniques et ombres portées.",
    heading: "Géométrie Descriptive et Méthode de Monge",
    intro: [
      "Sur l’épure, les projections horizontale et frontale d’un point se correspondent le long d’une ligne de rappel perpendiculaire à la ligne de terre. Déplacez un point dans l’une des vues puis redressez les plans pour retrouver sa position dans l’espace.",
      "Le rabattement autour d’une trace du plan permet de voir une figure en vraie grandeur. À partir de ces constructions, étudiez la pénétration d’une droite dans un cône, les sections coniques et le passage des ombres portées d’un plan de projection à l’autre.",
    ],
    curriculum: "Exercices par thème", topic: "Méthode (en anglais)", studio: "Ouvrir l’atelier", languages: "Guides dans d’autres langues",
    families: {
      LineStudy: "Traces et vraie grandeur d’un segment", LinePlane: "Intersection d’une droite et d’un plan",
      PlanePlane: "Intersection de deux plans", PointPlane: "Distance d’un point à un plan",
      TrueShape: "Rabattement et vraie grandeur", SkewDistance: "Distance entre deux droites gauches",
      SurfaceSection: "Sections coniques et sections de solides", CastShadow: "Ombres portées",
      LineSolid: "Pénétration d’une droite dans un solide", Sandbox: "Atelier de constructions libres",
    },
  },
  de: {
    title: "Darstellende Geometrie und Zweitafelprojektion | monGD",
    description: "Üben Sie Zweitafelprojektion mit interaktiven Aufgaben zu wahrer Größe, Durchstoßpunkten, Kegelschnitten und Schattenkonstruktion.",
    heading: "Darstellende Geometrie und Zweitafelprojektion",
    intro: [
      "Bei der Zweitafelprojektion gehören Grundriss und Aufriss eines Punktes zum selben Ordner senkrecht zur Rissachse. Verschieben Sie einen Punkt in einem Riss und klappen Sie die Projektionsebenen auf, um seine Lage im Raum zu prüfen.",
      "Durch Umklappen einer schrägen Ebene um ihre Spur erscheint eine Figur in wahrer Größe. Die Übungen führen weiter zu Durchstoßpunkten, Kegelschnitten und zur Schattenkonstruktion auf Grund- und Aufrisstafel.",
    ],
    curriculum: "Aufgaben nach Thema", topic: "Methode (auf Englisch)", studio: "Zeichenstudio öffnen", languages: "Einführungen in anderen Sprachen",
    families: {
      LineStudy: "Spurpunkte und wahre Länge einer Strecke", LinePlane: "Durchstoßpunkt einer Geraden durch eine Ebene",
      PlanePlane: "Schnittgerade zweier Ebenen", PointPlane: "Abstand eines Punktes von einer Ebene",
      TrueShape: "Umklappen und wahre Größe", SkewDistance: "Abstand windschiefer Geraden",
      SurfaceSection: "Kegelschnitte und Körperschnitte", CastShadow: "Schattenkonstruktion",
      LineSolid: "Durchstoßpunkte an Kegel, Zylinder und Kugel", Sandbox: "Werkstatt für freie Konstruktionen",
    },
  },
} satisfies Record<string, Locale>
