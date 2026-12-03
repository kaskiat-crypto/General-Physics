/**
 * Base de conocimiento teórico de Física General (1.º de carrera / 2.º de Bachillerato).
 * Se usa tanto en la interfaz (apartado Teoría) como para construir el prompt de sistema de la IA.
 * Las ecuaciones se escriben en notación matemática habitual (símbolos Unicode), no en notación de programación.
 */
import type { Domain } from "./types";

export interface Eq {
  name: string;
  eq: string;
}

export interface Block {
  id: string;
  n: number;
  title: string;
  domain: Domain;
  summary: string;
  intuition: string[];
  laws: string[];
  validity: string[];
  exercises: string[];
  equations: Eq[];
}

export const BLOCKS: Block[] = [
  {
    id: "cinematica",
    n: 1,
    title: "Cinemática",
    domain: "cinematica",
    summary: "Descripción del movimiento (1D, 2D y 3D) sin atender a sus causas: posición, velocidad y aceleración como funciones del tiempo.",
    intuition: [
      "La posición r(t) es una curva en el espacio; la velocidad es siempre tangente a esa curva y la aceleración mide cómo cambia la velocidad, tanto en módulo (aceleración tangencial) como en dirección (aceleración normal).",
      "En el tiro parabólico los movimientos horizontal y vertical son independientes: uniforme en x y uniformemente acelerado en y. Por eso la trayectoria es una parábola.",
      "En un problema de encuentro, la condición física es siempre la misma: igualar las posiciones de los móviles en el mismo instante, x_A(t) = x_B(t), y resolver la ecuación en t.",
    ],
    laws: [
      "Principio de superposición de movimientos independientes (Galileo).",
      "Aditividad de velocidades entre sistemas de referencia en traslación relativa uniforme (relatividad galileana).",
      "Descomposición intrínseca de la aceleración en componentes tangencial y normal.",
    ],
    validity: [
      "Las fórmulas de MRUA y de tiro parabólico exigen aceleración constante (g constante, sin rozamiento del aire).",
      "El tiro parabólico supone un campo gravitatorio uniforme y alcances pequeños frente al radio terrestre.",
      "Los ejes y signos deben fijarse explícitamente: en caída libre se indica si el eje y positivo apunta hacia arriba o hacia abajo.",
      "La velocidad relativa galileana solo es válida para velocidades mucho menores que la de la luz.",
    ],
    exercises: [
      "MRU y problemas de encuentro o persecución (móvil uniforme y otro que acelera desde una posición y un instante dados).",
      "MRUA, caída libre y tiro vertical con signo de referencia explícito.",
      "Tiro parabólico / oblicuo en 2D y 3D: alcance, altura máxima y tiempo de vuelo.",
      "Movimiento circular uniforme (MCU) y uniformemente acelerado (MCUA); relaciones lineales-angulares.",
      "Cinemática tridimensional general y cambio de sistema de referencia (velocidad relativa).",
    ],
    equations: [
      { name: "Vector posición", eq: "r(t) = x(t) i + y(t) j + z(t) k" },
      { name: "Velocidad media", eq: "v_med = Δr / Δt" },
      { name: "Velocidad instantánea", eq: "v(t) = dr/dt = (dx/dt) i + (dy/dt) j + (dz/dt) k" },
      { name: "Aceleración media", eq: "a_med = Δv / Δt" },
      { name: "Aceleración instantánea", eq: "a(t) = dv/dt = d²r/dt²" },
      { name: "Descomposición intrínseca", eq: "a(t) = a_t u_t + a_n u_n ;  a_t = dv/dt ;  a_n = v² / ρ  (ρ = radio de curvatura)" },
      { name: "MRU", eq: "x(t) = x₀ + v·(t − t₀)" },
      { name: "MRUA: posición", eq: "x(t) = x₀ + v₀·(t − t₀) + ½·a·(t − t₀)²" },
      { name: "MRUA: velocidad", eq: "v(t) = v₀ + a·(t − t₀)" },
      { name: "MRUA: sin tiempo", eq: "v² − v₀² = 2·a·(x − x₀)" },
      { name: "Tiro parabólico: posición", eq: "x(t) = x₀ + v₀·cos θ·t ;  y(t) = y₀ + v₀·sen θ·t − ½·g·t²" },
      { name: "Tiro parabólico: velocidad", eq: "vₓ(t) = v₀·cos θ ;  v_y(t) = v₀·sen θ − g·t" },
      { name: "Movimiento circular: ángulo", eq: "θ(t) = θ₀ + ω₀·t + ½·α·t²" },
      { name: "Movimiento circular: velocidad angular", eq: "ω(t) = ω₀ + α·t" },
      { name: "Relaciones lineales-angulares", eq: "s = R·θ ;  v_t = ω·R ;  a_t = α·R ;  a_c = ω²·R = v² / R" },
      { name: "Velocidad relativa", eq: "v_A,C = v_A,B + v_B,C" },
    ],
  },
  {
    id: "dinamica",
    n: 2,
    title: "Dinámica de la partícula y sistemas",
    domain: "dinamica",
    summary: "Relación entre las fuerzas y el movimiento: leyes de Newton, rozamiento, poleas, dinámica circular, impulso y colisiones.",
    intuition: [
      "La fuerza neta no produce velocidad, sino cambio de velocidad: ΣF = m·a. Un cuerpo en equilibrio puede moverse con velocidad constante.",
      "El diagrama de cuerpo libre es el primer paso: se dibujan solo las fuerzas que actúan sobre el cuerpo (peso, normal, tensión, rozamiento) y se proyectan en ejes adaptados al movimiento.",
      "En una colisión las fuerzas internas son enormes pero breves; si la fuerza externa neta es nula, el momento lineal total se conserva aunque la energía cinética no.",
    ],
    laws: [
      "Primera ley de Newton (inercia), segunda ley (ΣF = dp/dt) y tercera ley (acción y reacción).",
      "Ley de Hooke para fuerzas elásticas y modelos de rozamiento de Coulomb (estático y cinético).",
      "Conservación del momento lineal en sistemas aislados.",
    ],
    validity: [
      "Las leyes de Newton se aplican en sistemas de referencia inerciales; en uno acelerado aparecen fuerzas ficticias.",
      "Cuerdas y poleas ideales: masa nula, inextensibles y sin rozamiento, por lo que la tensión es la misma a ambos lados.",
      "El rozamiento cinético es constante (f_c = μ_c·N) y opuesto al movimiento relativo; el estático toma cualquier valor hasta μ_e·N.",
      "La ley de Hooke es válida dentro del límite elástico del muelle.",
    ],
    exercises: [
      "Leyes de Newton en 1D, 2D y 3D: diagrama de cuerpo libre, tensión de cuerdas ideales, fuerza normal.",
      "Plano inclinado con y sin rozamiento (subiendo o bajando).",
      "Sistemas con poleas ideales: máquina de Atwood y plano inclinado con masa colgante.",
      "Dinámica circular: peralte, péndulo cónico, curva plana con rozamiento, bucle vertical.",
      "Fuerzas dependientes del tiempo, la velocidad o la posición (−bv, −kx).",
      "Cantidad de movimiento, impulso y colisiones elásticas e inelásticas; centro de masas.",
    ],
    equations: [
      { name: "Segunda ley de Newton", eq: "ΣF = m·a = dp/dt ;  p = m·v" },
      { name: "Impulso mecánico", eq: "J = ∫F dt = Δp" },
      { name: "Peso", eq: "P = m·g" },
      { name: "Rozamiento cinético", eq: "f_c = μ_c·N  (opuesto al movimiento relativo)" },
      { name: "Rozamiento estático máximo", eq: "f_e,max = μ_e·N" },
      { name: "Plano inclinado", eq: "P_paralela = m·g·sen α ;  P_perp = m·g·cos α" },
      { name: "Fuerza elástica (Hooke)", eq: "F_e = −k·(x − x_eq)" },
      { name: "Conservación del momento lineal", eq: "Σ m_i·v_i,antes = Σ m_i·v_i,después  (si F_ext,neta = 0)" },
      { name: "Coeficiente de restitución", eq: "e = −(v₂f − v₁f) / (v₂i − v₁i)   (e = 1 elástico; 0 < e < 1 inelástico; e = 0 plástico)" },
      { name: "Centro de masas", eq: "r_CM = Σ m_i·r_i / Σ m_i ;  v_CM = Σ m_i·v_i / M" },
      { name: "Péndulo cónico", eq: "T·cos θ = m·g ;  T·sen θ = m·ω²·r ;  ω = √(g / (L·cos θ))" },
      { name: "Máquina de Atwood", eq: "a = (m₂ − m₁)·g / (m₁ + m₂) ;  T = 2·m₁·m₂·g / (m₁ + m₂)" },
    ],
  },
  {
    id: "energia",
    n: 3,
    title: "Trabajo, energía y potencia",
    domain: "energia",
    summary: "El trabajo mide la transferencia de energía mediante fuerzas; el teorema trabajo-energía y la conservación de la energía mecánica simplifican muchos problemas.",
    intuition: [
      "Solo la componente de la fuerza a lo largo del desplazamiento realiza trabajo. La normal, perpendicular al movimiento, no trabaja.",
      "Las fuerzas conservativas (peso, elástica, gravitatoria) almacenan energía en forma de energía potencial; el rozamiento la disipa y su trabajo es negativo.",
      "Resolver con energías evita integrar la ecuación del movimiento: solo importan los estados inicial y final.",
    ],
    laws: [
      "Teorema de las fuerzas vivas (trabajo – energía cinética).",
      "Conservación de la energía mecánica cuando solo actúan fuerzas conservativas.",
      "Una fuerza es conservativa si deriva de un potencial: F = −∇U.",
    ],
    validity: [
      "E = K + U se conserva únicamente si el trabajo de las fuerzas no conservativas es nulo.",
      "U = m·g·y es válida cerca de la superficie terrestre (g constante); lejos se usa U = −GMm/r.",
      "El teorema trabajo-energía es siempre válido para una partícula, con W el trabajo de todas las fuerzas.",
    ],
    exercises: [
      "Trabajo de fuerzas constantes o variables a lo largo de una trayectoria.",
      "Teorema trabajo – energía cinética.",
      "Energía potencial gravitatoria y elástica; conservación de la energía mecánica.",
      "Problemas mixtos: plano inclinado con rozamiento + resorte, bucle o lanzamiento.",
      "Potencia instantánea y media.",
    ],
    equations: [
      { name: "Trabajo diferencial y total", eq: "dW = F·dr ;  W = ∫ₐᵇ F·dr" },
      { name: "Trabajo de fuerza constante", eq: "W = F·Δr = F·Δr·cos φ" },
      { name: "Energía cinética", eq: "K = ½·m·v²" },
      { name: "Teorema trabajo-energía", eq: "W_total = ΔK = K_B − K_A" },
      { name: "Fuerza conservativa y potencial", eq: "F_c = −∇U ;  en 1D: F_x = −dU/dx" },
      { name: "Energía potencial gravitatoria (superficie)", eq: "U_g = m·g·y" },
      { name: "Energía potencial elástica", eq: "U_e = ½·k·Δx²" },
      { name: "Energía mecánica", eq: "E = K + U ;  si solo actúan fuerzas conservativas: ΔE = 0 (E_A = E_B)" },
      { name: "Fuerzas no conservativas", eq: "W_nc = ΔE = (K_B + U_B) − (K_A + U_A)" },
      { name: "Potencia", eq: "P = dW/dt = F·v ;  P_med = ΔW / Δt" },
    ],
  },
  {
    id: "rotacion",
    n: 4,
    title: "Sólido rígido y rotación",
    domain: "rotacion",
    summary: "Dinámica de cuerpos extensos: momento de una fuerza, momento de inercia, momento angular, rodadura y equilibrio estático.",
    intuition: [
      "El momento de inercia I es la 'masa rotacional': depende de cuánta masa hay y de lo lejos que está del eje. A igual masa y radio, un aro gira más difícilmente que una esfera maciza.",
      "Al rodar sin deslizar, parte de la energía se invierte en rotación; por eso los cuerpos con menor I/(m·R²) bajan antes por un plano inclinado.",
      "Si no hay momentos externos, el momento angular se conserva: al acercar masas al eje la velocidad angular aumenta (patinadora).",
    ],
    laws: [
      "Ecuación fundamental de la rotación: Στ = I·α.",
      "Conservación del momento angular si Στ_ext = 0.",
      "Teorema de Steiner (ejes paralelos).",
      "Condiciones de equilibrio estático: ΣF = 0 y Στ = 0.",
    ],
    validity: [
      "Στ = I·α supone I constante y un eje fijo (o que pasa por el centro de masas).",
      "La rodadura sin deslizamiento exige v_CM = ω·R y que el rozamiento estático no supere μ_e·N; este rozamiento no disipa energía.",
      "Los momentos deben calcularse respecto del mismo punto en todas las ecuaciones.",
    ],
    exercises: [
      "Torque respecto a un punto o eje y momento angular.",
      "Momentos de inercia (aro, disco, esfera maciza/hueca, varilla) y teorema de Steiner.",
      "Dinámica de rotación en eje fijo y rodadura sin deslizamiento.",
      "Energía cinética de rotación y de rodadura.",
      "Equilibrio estático de un sólido rígido.",
    ],
    equations: [
      { name: "Torque (vectorial)", eq: "τ = r × F" },
      { name: "Torque (módulo)", eq: "τ = r·F·sen φ = F·d_brazo" },
      { name: "Momento angular de una partícula", eq: "L = r × p" },
      { name: "Sólido rígido en eje fijo", eq: "L_z = I·ω" },
      { name: "Ecuación fundamental de rotación", eq: "Στ_ext = dL/dt = I·α  (I constante)" },
      { name: "Conservación del momento angular", eq: "L_inicial = L_final ;  I_i·ω_i = I_f·ω_f  (si Στ_ext = 0)" },
      { name: "Teorema de Steiner", eq: "I = I_CM + M·d²" },
      { name: "Momentos de inercia (CM)", eq: "aro: M·R² ;  disco: ½·M·R² ;  esfera maciza: ⅖·M·R² ;  esfera hueca: ⅔·M·R² ;  varilla (centro): M·L²/12" },
      { name: "Energía cinética de rotación", eq: "K_rot = ½·I·ω²" },
      { name: "Rodadura sin deslizamiento", eq: "v_CM = ω·R ;  K_total = ½·M·v_CM² + ½·I_CM·ω²" },
      { name: "Aceleración en plano inclinado", eq: "a = g·sen α / (1 + I_CM/(M·R²))" },
      { name: "Equilibrio estático", eq: "ΣF = 0 ;  Στ_O = 0" },
    ],
  },
  {
    id: "gravitacion",
    n: 5,
    title: "Gravitación universal",
    domain: "gravitacion",
    summary: "Interacción gravitatoria entre masas: campo, energía potencial, órbitas, leyes de Kepler y velocidad de escape.",
    intuition: [
      "Una órbita es una caída libre continua: el cuerpo cae hacia el planeta pero su velocidad tangencial hace que 'falle' el suelo.",
      "La energía mecánica orbital es negativa para órbitas ligadas; cuando E ≥ 0 el cuerpo escapa. La órbita circular tiene K = −E y U = 2E.",
      "Según la segunda ley de Kepler, el radio vector barre áreas iguales en tiempos iguales: el satélite es más rápido en el perigeo.",
    ],
    laws: [
      "Ley de gravitación universal de Newton.",
      "Leyes de Kepler: órbitas elípticas, ley de las áreas y T² ∝ a³.",
      "Conservación de la energía mecánica y del momento angular en el campo central.",
    ],
    validity: [
      "La expresión U = −GMm/r toma U = 0 en el infinito; difiere de m·g·h, que solo es válida cerca de la superficie.",
      "Se suponen masas puntuales o distribuciones esféricas (teorema de las capas de Newton), con M ≫ m.",
      "Las fórmulas de órbita circular valen igualmente para la elíptica sustituyendo r por el semieje mayor a (T y E).",
    ],
    exercises: [
      "Campo y fuerza gravitatoria entre masas puntuales o distribuciones esféricas.",
      "Velocidad orbital, periodo y energía mecánica en órbitas circulares y elípticas (Kepler).",
      "Velocidad de escape desde la superficie o desde un radio orbital.",
      "Energía potencial gravitatoria con referencia en el infinito.",
    ],
    equations: [
      { name: "Ley de gravitación universal", eq: "F_g = −G·(m₁·m₂ / r²)·u_r" },
      { name: "Campo gravitatorio", eq: "g(r) = F_g / m = −G·(M / r²)·u_r" },
      { name: "Energía potencial gravitatoria", eq: "U(r) = −G·M·m / r" },
      { name: "Órbita circular (equilibrio centrípeto)", eq: "G·M·m / r² = m·v² / r = m·ω²·r" },
      { name: "Velocidad orbital", eq: "v_orb = √(G·M / r)" },
      { name: "Periodo orbital", eq: "T = 2π·r / v_orb = 2π·√(r³ / (G·M))" },
      { name: "Tercera ley de Kepler", eq: "T² = (4π² / (G·M))·r³" },
      { name: "Energía mecánica orbital circular", eq: "E = K + U = ½·G·M·m/r − G·M·m/r = −G·M·m / (2r)" },
      { name: "Velocidad de escape", eq: "v_esc = √(2·G·M / R)  (E_total ≥ 0 en r = R)" },
    ],
  },
  {
    id: "ondas_fluidos",
    n: 6,
    title: "Oscilaciones, ondas y fluidos",
    domain: "ondas_fluidos",
    summary: "Movimiento armónico simple, propagación de ondas mecánicas, interferencia, hidrostática y dinámica de fluidos ideales.",
    intuition: [
      "El MAS aparece siempre que la fuerza recuperadora es proporcional al desplazamiento: a = −ω²·x. La energía oscila entre cinética y potencial y la total es constante.",
      "Una onda transporta energía y fase sin transportar materia: cada partícula del medio oscila alrededor de su posición de equilibrio.",
      "En un fluido ideal, donde la sección se estrecha la velocidad aumenta (continuidad) y la presión disminuye (Bernoulli).",
    ],
    laws: [
      "Ley de Hooke y movimiento armónico simple.",
      "Principio de superposición de ondas (interferencia y ondas estacionarias).",
      "Principios de Pascal y de Arquímedes; ecuaciones de continuidad y de Bernoulli.",
    ],
    validity: [
      "El péndulo simple es armónico solo para pequeños ángulos (sen θ ≈ θ); para amplitudes mayores el periodo aumenta.",
      "Bernoulli: flujo estacionario, no viscoso, incompresible y a lo largo de una línea de corriente.",
      "La ecuación de onda armónica supone un medio lineal y no dispersivo.",
    ],
    exercises: [
      "MAS: masa-resorte, péndulo simple (pequeños ángulos) y energía en el MAS.",
      "Ondas armónicas: longitud de onda, frecuencia, velocidad, interferencia y ondas estacionarias.",
      "Hidrostática: presión con la profundidad, Pascal, Arquímedes y flotabilidad.",
      "Dinámica de fluidos ideales: continuidad y Bernoulli.",
    ],
    equations: [
      { name: "MAS: posición", eq: "x(t) = A·cos(ω·t + φ₀)" },
      { name: "MAS: velocidad", eq: "v(t) = −A·ω·sen(ω·t + φ₀)" },
      { name: "MAS: aceleración", eq: "a(t) = −A·ω²·cos(ω·t + φ₀) = −ω²·x(t)" },
      { name: "Frecuencia angular y periodo", eq: "ω = 2π·f = 2π / T" },
      { name: "Masa-resorte", eq: "ω = √(k / m)" },
      { name: "Péndulo simple (θ pequeño)", eq: "ω = √(g / L)" },
      { name: "Energía total en el MAS", eq: "E = ½·k·A² = ½·m·ω²·A²" },
      { name: "Onda armónica", eq: "y(x, t) = A·sen(k·x − ω·t + φ₀)" },
      { name: "Velocidad de la onda", eq: "v = λ·f = ω / k ;  k = 2π / λ" },
      { name: "Presión hidrostática", eq: "P(h) = P₀ + ρ·g·h" },
      { name: "Empuje de Arquímedes", eq: "E_b = ρ_fluido·V_sumergido·g" },
      { name: "Ecuación de continuidad", eq: "A₁·v₁ = A₂·v₂  (fluido incompresible)" },
      { name: "Ecuación de Bernoulli", eq: "P₁ + ½·ρ·v₁² + ρ·g·y₁ = P₂ + ½·ρ·v₂² + ρ·g·y₂" },
    ],
  },
  {
    id: "termodinamica",
    n: 7,
    title: "Termodinámica",
    domain: "termodinamica",
    summary: "Gases ideales, primer y segundo principio, procesos termodinámicos, máquinas térmicas y ciclo de Carnot.",
    intuition: [
      "El área encerrada bajo la curva P–V es el trabajo realizado por el gas; en un ciclo, el área interior es el trabajo neto.",
      "La energía interna de un gas ideal depende solo de la temperatura: ΔU = n·C_V·ΔT, sea cual sea el proceso.",
      "Ninguna máquina térmica puede convertir todo el calor en trabajo: el segundo principio fija el máximo rendimiento de Carnot.",
    ],
    laws: [
      "Ecuación de estado del gas ideal.",
      "Primer principio: conservación de la energía con calor y trabajo.",
      "Segundo principio: enunciados de Kelvin-Planck y Clausius; teorema de Carnot.",
    ],
    validity: [
      "Convenio usado: W es el trabajo realizado POR el sistema (W = ∫P dV), de modo que ΔU = Q − W. Si se usa el trabajo recibido, ΔU = Q + W_recibido.",
      "Las ecuaciones de procesos son válidas para procesos reversibles (cuasiestáticos) de gas ideal.",
      "Las temperaturas deben expresarse siempre en kelvin.",
      "C_V = 3R/2 (monoatómico) y 5R/2 (diatómico a temperatura moderada).",
    ],
    exercises: [
      "Gas ideal, temperatura cinética y energía interna (monoatómico/diatómico).",
      "Primer principio y procesos isócoro, isobárico, isotermo y adiabático; trabajo P–V.",
      "Máquinas térmicas, rendimiento y ciclo de Carnot.",
    ],
    equations: [
      { name: "Gas ideal", eq: "P·V = n·R·T = N·k_B·T   (R = 8,314 J/(mol·K) ;  k_B = 1,381×10⁻²³ J/K)" },
      { name: "Energía interna", eq: "ΔU = n·C_V·ΔT   (monoatómico: C_V = 3R/2 ;  diatómico: C_V = 5R/2)" },
      { name: "Primer principio", eq: "ΔU = Q − W   (W = ∫P dV realizado por el sistema)" },
      { name: "Isobárico", eq: "W = P·(V₂ − V₁)" },
      { name: "Isotermo (gas ideal)", eq: "W = n·R·T·ln(V₂ / V₁)" },
      { name: "Adiabático reversible", eq: "P·V^γ = cte ;  T·V^(γ−1) = cte ;  γ = C_P / C_V" },
      { name: "Rendimiento térmico", eq: "η = W_neto / Q_abs = 1 − |Q_ced| / Q_abs" },
      { name: "Rendimiento de Carnot", eq: "η_Carnot = 1 − T_fría / T_caliente  (temperaturas en kelvin)" },
    ],
  },
  {
    id: "electromagnetismo",
    n: 8,
    title: "Electromagnetismo",
    domain: "electromagnetismo",
    summary: "Interacción eléctrica y magnética: campos, potencial, fuerza de Lorentz, campos creados por corrientes e inducción electromagnética.",
    intuition: [
      "La fuerza magnética es siempre perpendicular a la velocidad: curva la trayectoria pero no cambia el módulo de la velocidad ni realiza trabajo. Por eso una carga con v ⟂ B describe una circunferencia.",
      "Si la velocidad tiene componente paralela a B, esa componente no se altera y la trayectoria es una hélice.",
      "La ley de Faraday-Lenz: una variación del flujo magnético induce una fem que se opone a la causa que la produce.",
    ],
    laws: [
      "Ley de Coulomb y principio de superposición.",
      "Fuerza de Lorentz.",
      "Ley de Biot-Savart / Ampère para el campo de corrientes.",
      "Ley de Faraday-Lenz.",
    ],
    validity: [
      "Coulomb: cargas puntuales en reposo (o distribuciones esféricas) en el vacío.",
      "Las fórmulas del radio ciclotrón valen para B uniforme y velocidades no relativistas, con B perpendicular a v.",
      "B = μ₀I/(2πr) es válido para un hilo recto muy largo; B = μ₀nI para un solenoide ideal (largo) en su interior.",
    ],
    exercises: [
      "Ley de Coulomb, campo y potencial eléctrico de cargas puntuales o distribuciones simples.",
      "Movimiento de cargas en campos E y B uniformes: Lorentz, trayectoria circular/helicoidal, selector de velocidades.",
      "Campo magnético de corrientes (hilo, espira, solenoide) y fuerza sobre un conductor.",
      "Ley de Faraday-Lenz e inducción básica.",
    ],
    equations: [
      { name: "Ley de Coulomb", eq: "F_e = k_e·(q₁·q₂ / r²)·u_r ;  k_e = 1/(4π·ε₀) ≈ 8,988×10⁹ N·m²/C²" },
      { name: "Campo eléctrico", eq: "E = F_e / q ;  carga puntual: E = k_e·(Q / r²)·u_r" },
      { name: "Potencial eléctrico", eq: "V = k_e·Q / r  (V = 0 en el infinito) ;  E = −∇V ;  ΔU_e = q·ΔV" },
      { name: "Fuerza de Lorentz", eq: "F_L = q·(E + v × B)" },
      { name: "Radio ciclotrón", eq: "R = m·v / (|q|·B)" },
      { name: "Frecuencia ciclotrón", eq: "ω_c = |q|·B / m" },
      { name: "Fuerza magnética sobre corriente", eq: "F_m = I·(L × B)" },
      { name: "Hilo recto largo", eq: "B = μ₀·I / (2π·r)   (μ₀ = 4π×10⁻⁷ T·m/A)" },
      { name: "Solenoide ideal", eq: "B = μ₀·n·I" },
      { name: "Ley de Faraday-Lenz", eq: "fem_ind = −dΦ_B/dt ;  Φ_B = ∫B·dA" },
    ],
  },
];

export const blockById = (id: string) => BLOCKS.find((b) => b.id === id) ?? BLOCKS[0];

/** Resumen compacto de todas las ecuaciones obligatorias, para el prompt de sistema de la IA. */
export function equationsForPrompt(): string {
  return BLOCKS.map(
    (b) =>
      `BLOQUE ${b.n}: ${b.title.toUpperCase()}\nTipos: ${b.exercises.join(" | ")}\nEcuaciones:\n` +
      b.equations.map((e) => `- ${e.name}: ${e.eq}`).join("\n"),
  ).join("\n\n");
}
