/* Nuberu · catálogos de la interfaz (sin dependencias).
   El build concatena este archivo antes de app.js dentro de un mismo ámbito (IIFE), así que
   todo lo que se declara aquí está disponible en app.js. Para añadir o quitar especialidades,
   temas o niveles basta con editar estas listas. */
// Especialidades con plazas MIR en la convocatoria 2026-2027
const MED = ['Alergología','Análisis Clínicos','Anatomía Patológica','Anestesiología y Reanimación','Angiología y Cirugía Vascular','Aparato Digestivo',
  'Bioquímica Clínica','Cardiología','Cirugía Cardiovascular','Cirugía General y del Aparato Digestivo','Cirugía Oral y Maxilofacial',
  'Cirugía Ortopédica y Traumatología','Cirugía Pediátrica','Cirugía Plástica, Estética y Reparadora','Cirugía Torácica',
  'Dermatología Médico-Quirúrgica y Venereología','Endocrinología y Nutrición','Farmacología Clínica','Geriatría','Hematología y Hemoterapia',
  'Inmunología','Medicina de Urgencias y Emergencias','Medicina del Trabajo','Medicina Familiar y Comunitaria','Medicina Física y Rehabilitación',
  'Medicina Intensiva','Medicina Interna','Medicina Legal y Forense','Medicina Nuclear','Medicina Preventiva y Salud Pública',
  'Microbiología y Parasitología','Nefrología','Neumología','Neurocirugía','Neurofisiología Clínica','Neurología','Obstetricia y Ginecología',
  'Oftalmología','Oncología Médica','Oncología Radioterápica','Otorrinolaringología','Pediatría y sus Áreas Específicas','Psiquiatría',
  'Psiquiatría Infantil y de la Adolescencia','Radiodiagnóstico','Reumatología','Urología'].map(n => ({ n }));
// Enfermería: especialidades EIR con plazas en 2027 + unidades habituales del hospital
const ENF = [
  ...['Enfermería Familiar y Comunitaria','Enfermería Obstétrico-Ginecológica (Matrona)','Enfermería de Salud Mental','Enfermería Pediátrica',
      'Enfermería del Trabajo','Enfermería Geriátrica'].map(n => ({ n, eir: true })),
  ...['Urgencias y emergencias','Cuidados intensivos (UCI)','Quirófano y anestesia','Hospitalización médico-quirúrgica','Laboratorio clínico',
      'Oncología y hematología','Cuidados paliativos','Nefrología y diálisis','Neonatología','Cardiología y hemodinámica','Radiología e imagen',
      'Digestivo y endoscopias','Consultas externas','Hospitalización a domicilio','Gestión y supervisión'].map(n => ({ n })),
];
// Otras profesiones del hospital
const OTR = ['Fisioterapia','Farmacia hospitalaria','Psicología clínica','TCAE','Técnico/a de laboratorio','Técnico/a de imagen para el diagnóstico',
  'Técnico/a de radioterapia','Técnico/a de anatomía patológica','Terapia ocupacional','Logopedia','Dietética y nutrición','Radiofísica hospitalaria',
  'Trabajo social sanitario','Gestión y administración sanitaria'].map(n => ({ n }));
const LISTS = { med: MED, enf: ENF, otr: OTR };
const CATS = [
  { id: 'clinica', n: 'Clínica', t: ['Seguridad del paciente','Medicamentos y alertas','Infecciones y antibióticos','Heridas y úlceras','Dolor',
    'Cuidados paliativos','Urgencias','Salud mental','Vacunas','Nutrición','Geriatría y fragilidad','Pediatría'] },
  { id: 'evidencia', n: 'Evidencia', t: ['Guías de práctica clínica','Revisiones Cochrane','Ensayos clínicos destacados','Metodología y estadística',
    'Escribir y publicar','Congresos y convocatorias','Becas y financiación','Salud pública y epidemiología','Enfermería basada en la evidencia'] },
  { id: 'tecnologia', n: 'Tecnología', t: ['IA en salud','Salud digital y telemedicina','Historia clínica electrónica','Wearables y monitorización',
    'Ciberseguridad','Robótica y cirugía','Genómica y medicina de precisión','Apps para profesionales'] },
  { id: 'profesion', n: 'Profesión', t: ['Gestión sanitaria','Calidad y acreditación','Liderazgo y equipos','Docencia','Bioética','Legislación sanitaria',
    'Comunicación con pacientes','Humanización','Sostenibilidad y salud planetaria','Empleo y oposiciones','Sanidad en Asturias'] },
  { id: 'bienestar', n: 'Bienestar', t: ['Turnos y sueño','Estrés y burnout','Ejercicio y deporte','Alimentación saludable','Mindfulness',
    'Conciliación y familia','Ergonomía y espalda','Finanzas personales'] },
  { id: 'ocio', n: 'Cultura y ocio', t: ['Ciencia y divulgación','Historia de la medicina','Libros','Cine y series','Podcasts','Viajes','Cocina',
    'Montaña y naturaleza','Fotografía','Tecnología y gadgets','Idiomas','Humor sanitario'] },
];
// temas que ya cubre una especialidad (no se duplican)
const OVERLAP = [
  [/urgencias/, 'Urgencias'], [/geriatr/, 'Geriatría y fragilidad'], [/psiquiatr|salud mental|psicologia/, 'Salud mental'],
  [/pediatr|neonatolog/, 'Pediatría'], [/paliativ/, 'Cuidados paliativos'], [/preventiva/, 'Salud pública y epidemiología'],
  [/microbiolog/, 'Infecciones y antibióticos'], [/farmacologia|farmacia/, 'Medicamentos y alertas'], [/nutricion|dietetica/, 'Nutrición'],
  [/gestion/, 'Gestión sanitaria'],
];
const LEVELS = [
  { n: 'Orbayu', lv: 'Nivel 1 · Esencial', ds: 'Lo esencial, en lenguaje claro. Indicado para temas nuevos.', say: 'Orbayu: lo esencial, sin mojarte mucho.' },
  { n: 'Chaparrón', lv: 'Nivel 2 · Profesional', ds: 'Datos clave y su aplicación en la práctica asistencial.', say: 'Chaparrón: datos clave para tu día a día.', badge: 'Recomendado' },
  { n: 'Tormenta', lv: 'Nivel 3 · Avanzado', ds: 'Metodología, resultados y acceso a la fuente primaria.', say: 'Tormenta: metodología y cifras. ¡Agárrate!' },
];
const LV_TEXT = ['Qué ha cambiado, en dos frases claras.', 'Lo esencial, los datos clave y qué significa para tu turno.',
  'Diseño del estudio, cifras principales y enlace a la fuente primaria.'];
const REASONS = ['Demasiados correos', 'Contenido poco útil', 'Temas poco relevantes', 'Falta de tiempo', 'Otro motivo'];
const FUN = ['¡Llueven novedades!', 'En la mitología asturiana, el Nuberu manda en nubes y tormentas.', '¿Orbayu, chaparrón o tormenta? Tú decides el nivel.',
  'Leerlo todo es imposible. Para eso estoy yo.', 'Prometo no llenarte el correo: una vez a la semana.'];
const MAX = 5;
