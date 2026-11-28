export type AppModuleId =
  | 'dashboard'
  | 'plantel'
  | 'reproducao'
  | 'sanidade'
  | 'documentos'
  | 'nutricao'
  | 'treinamento'
  | 'financeiro'
  | 'configuracoes';

export type MemberRole = 'Proprietario' | 'Veterinario' | 'Tratador' | 'Financeiro';
export type TeamInviteRole = Exclude<MemberRole, 'Proprietario'>;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  activeHarasId?: string;
  theme?: 'light' | 'dark';
}

export interface Haras {
  id: string;
  name: string;
  cnpjCpf?: string;
  location?: string;
  logoUrl?: string;
  ownerId: string;
  memberUids: string[];
  fixedCostPerHorse: number;
}

export interface HarasMember {
  id: string;
  uid: string;
  harasId: string;
  ownerId: string;
  displayName: string;
  email: string;
  role: MemberRole;
  status: 'active' | 'invited';
  inviteCode?: string;
}

export type HorseSex = 'Garanhão' | 'Égua' | 'Castrado' | 'Potro' | 'Potra';
export type HorseCategory = 'Matriz' | 'Reprodutor' | 'Competição' | 'Passeio' | 'Venda';
export type HorseStatus = 'Ativo' | 'Vendido' | 'Falecido';

export interface WeightPoint {
  month: string;
  weightKg: number;
}

export interface Horse {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  name: string;
  breeder?: string;
  horseOwner?: string;
  book?: string;
  registryNumber?: string;
  breed: string;
  chip?: string;
  coat?: string;
  exam?: string;
  alive?: boolean;
  blocked?: boolean;
  sex: HorseSex;
  birthDate?: string;
  category: HorseCategory;
  stall?: string;
  status: HorseStatus;
  photoUrl?: string;
  sireName?: string;
  damName?: string;
  paternalGrandsire?: string;
  paternalGranddam?: string;
  maternalGrandsire?: string;
  maternalGranddam?: string;
  awards?: string[];
  forSale?: boolean;
  salePrice?: number;
  weightKg?: number;
  bodyScore?: number;
  weightHistory?: WeightPoint[];
  notes?: string;
}

export type ReproductionType = 'Cobertura' | 'Ultrassom' | 'Parto' | 'VendaCobertura';
export type ReproductionMethod =
  | 'Monta Natural'
  | 'IA Sêmen Fresco'
  | 'IA Sêmen Resfriado'
  | 'IA Sêmen Congelado'
  | 'TE / ICSI';
export type PregnancyStatus = 'Aguardando' | 'Positivo' | 'Negativo' | 'Parida';

export interface ReproductionRecord {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  recordType: ReproductionType;
  mareId?: string;
  mareName: string;
  stallionId?: string;
  stallionName?: string;
  recipientMareName?: string;
  method?: ReproductionMethod;
  eventDate: string;
  follicleSizeMm?: number;
  pregnancyStatus: PregnancyStatus;
  fetalSex?: 'Indefinido' | 'Macho' | 'Fêmea';
  expectedFoalingDate?: string;
  foalName?: string;
  colostrumOk?: boolean;
  navelCareOk?: boolean;
  contractBuyer?: string;
  contractValue?: number;
  notes?: string;
}

export type HealthCategory =
  | 'Vacina'
  | 'Vermífugo'
  | 'Exame AIE/Mormo'
  | 'Clínico'
  | 'Ferrageamento';
export type HealthStatus = 'Em dia' | 'Atenção' | 'Vencido' | 'Concluído';

export interface HealthRecord {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  horseId: string;
  horseName: string;
  category: HealthCategory;
  title: string;
  activeIngredient?: string;
  professionalName?: string;
  eventDate: string;
  nextDueDate?: string;
  withdrawalDays?: number;
  cost?: number;
  status: HealthStatus;
  notes?: string;
}

export interface HealthReminder {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  title: string;
  category: HealthCategory;
  horseId?: string;
  horseName: string;
  frequencyDays: number;
  frequencyLabel: string;
  notifyTime: string;
  nextTriggerDate: string;
  active: boolean;
  lastNotifiedAt?: string;
  notes?: string;
}

export type DocType =
  | 'GTA'
  | 'Registro Genealógico'
  | 'Passaporte Equestre'
  | 'Atestado AIE/Mormo'
  | 'Nota Fiscal';

export interface DocumentRecord {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  horseId?: string;
  horseName: string;
  docType: DocType;
  title: string;
  gtaNumber?: string;
  movementDirection?: 'Saída' | 'Entrada' | 'Arquivo';
  issueDate: string;
  expiryDate?: string;
  origin?: string;
  destination?: string;
  truckPlate?: string;
  driverName?: string;
  fileUrl?: string;
  fileName?: string;
  notes?: string;
}

export interface NutritionPlan {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  horseId: string;
  horseName: string;
  stall: string;
  feedType: string;
  feedKgPerDay: number;
  hayType?: string;
  hayKgPerDay?: number;
  supplements?: string;
  feedingTimes?: string;
  medicationAlert?: string;
}

export type InventoryCategory =
  | 'Ração'
  | 'Volumoso/Feno'
  | 'Serragem'
  | 'Medicamento'
  | 'Suplemento';

export interface InventoryItem {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  name: string;
  category: InventoryCategory;
  unit: string;
  quantity: number;
  minQuantity: number;
  dailyConsumption?: number;
  unitCost?: number;
  supplier?: string;
}

export interface TrainingEvent {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  horseId: string;
  horseName: string;
  kind: 'Treino' | 'Prova / Exposição';
  title: string;
  trainer?: string;
  eventDate: string;
  periodStart?: string;
  periodEnd?: string;
  city?: string;
  state?: string;
  location?: string;
  discipline?: string;
  march?: string;
  judgeCount?: number;
  placement?: string;
  travelCost?: number;
  entryFee?: number;
  progressScore?: number;
  notes?: string;
}

export interface FinancialTransaction {
  id: string;
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  txType: 'Receita' | 'Despesa';
  category: string;
  description: string;
  amount: number;
  dueDate: string;
  paid: boolean;
  horseId?: string;
  horseName?: string;
  installmentInfo?: string;
  counterparty?: string;
  notes?: string;
}
