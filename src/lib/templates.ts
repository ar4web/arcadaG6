// Bilingual document templates (Arabic / English) for Saudi business and HR paperwork.
// These are starting points for review by counsel, not legal advice. Each template is a
// two-column table: English on the left (LTR), Arabic on the right (RTL). Placeholders are
// written as {key} and rendered as "Label [ Label ]" fields (for example Date [ Date ]) until filled in.

export type Lang = 'en' | 'ar';
export interface Bi { en: string; ar: string }
export type Block = { kind: 'p'; text: Bi } | { kind: 'list'; items: Bi[] };
export interface Section { heading: Bi; blocks: Block[] }
export interface DocTemplate {
  id: string;
  group: 'commercial' | 'hr';
  name: Bi;
  sections: Section[];
  signatories: Bi[];
  stamp: boolean;
  fingerprint?: boolean;
}

export interface FieldDef { label: string; en: string; ar: string }

/** Standard placeholders. The bracketed token is shown in the document until a value is entered. */
export const fields: Record<string, FieldDef> = {
  date: { label: 'Date', en: 'Date [ Date ]', ar: 'التاريخ [ التاريخ ]' },
  company: { label: 'Company name', en: 'Company Name [ Company Name ]', ar: 'اسم الشركة [ اسم الشركة ]' },
  cr: { label: 'CR number', en: 'CR Number [ CR Number ]', ar: 'رقم السجل التجاري [ رقم السجل التجاري ]' },
  vat: { label: 'VAT number', en: 'VAT Number [ VAT Number ]', ar: 'الرقم الضريبي [ الرقم الضريبي ]' },
  employee: { label: 'Employee name', en: 'Employee Name [ Employee Name ]', ar: 'اسم الموظف [ اسم الموظف ]' },
  id: { label: 'ID / Iqama number', en: 'ID/Iqama [ ID/Iqama ]', ar: 'رقم الهوية/الإقامة [ رقم الهوية/الإقامة ]' },
  counterparty: { label: 'Counterparty name', en: 'Counterparty Name [ Counterparty Name ]', ar: 'اسم الطرف الثاني [ اسم الطرف الثاني ]' },
  scope: { label: 'Scope of work', en: 'Scope of Work [ Scope of Work ]', ar: 'نطاق العمل [ نطاق العمل ]' },
  purpose: { label: 'Purpose', en: 'Purpose [ Purpose ]', ar: 'الغرض [ الغرض ]' },
  amount: { label: 'Amount (riyals)', en: 'Amount [ Amount ]', ar: 'المبلغ [ المبلغ ]' },
  total_amount: { label: 'Total amount (riyals)', en: 'Total Amount [ Total Amount ]', ar: 'المبلغ الإجمالي [ المبلغ الإجمالي ]' },
  vat_amount: { label: 'VAT amount (riyals)', en: 'VAT Amount [ VAT Amount ]', ar: 'مبلغ الضريبة [ مبلغ الضريبة ]' },
  quantity: { label: 'Quantity', en: 'Quantity [ Quantity ]', ar: 'الكمية [ الكمية ]' },
  payment: { label: 'Payment terms', en: 'Payment Terms [ Payment Terms ]', ar: 'شروط الدفع [ شروط الدفع ]' },
  start: { label: 'Start date', en: 'Start Date [ Start Date ]', ar: 'تاريخ البداية [ تاريخ البداية ]' },
  end: { label: 'End date', en: 'End Date [ End Date ]', ar: 'تاريخ النهاية [ تاريخ النهاية ]' },
  notice: { label: 'Notice period', en: 'Notice Period [ Notice Period ]', ar: 'مدة الإشعار [ مدة الإشعار ]' },
  duration: { label: 'Duration', en: 'Duration [ Duration ]', ar: 'المدة [ المدة ]' },
  days: { label: 'Days', en: 'Days [ Days ]', ar: 'عدد الأيام [ عدد الأيام ]' },
  city: { label: 'City', en: 'City [ City ]', ar: 'المدينة [ المدينة ]' },
  address: { label: 'Address', en: 'Address [ Address ]', ar: 'العنوان [ العنوان ]' },
  job: { label: 'Job title', en: 'Job Title [ Job Title ]', ar: 'المسمى الوظيفي [ المسمى الوظيفي ]' },
  current_job: { label: 'Current job title', en: 'Current Job Title [ Current Job Title ]', ar: 'المسمى الوظيفي الحالي [ المسمى الوظيفي الحالي ]' },
  basic: { label: 'Basic salary (riyals)', en: 'Basic Salary [ Basic Salary ]', ar: 'الراتب الأساسي [ الراتب الأساسي ]' },
  total_salary: { label: 'Total salary (riyals)', en: 'Total Salary [ Total Salary ]', ar: 'إجمالي الراتب [ إجمالي الراتب ]' },
  current_salary: { label: 'Current salary (riyals)', en: 'Current Salary [ Current Salary ]', ar: 'الراتب الحالي [ الراتب الحالي ]' },
  reason: { label: 'Reason / comments', en: 'Reason [ Reason ]', ar: 'السبب [ السبب ]' },
  action: { label: 'Required action', en: 'Required Action [ Required Action ]', ar: 'الإجراء المطلوب [ الإجراء المطلوب ]' },
  rating: { label: 'Performance rating', en: 'Performance Rating [ Performance Rating ]', ar: 'تقييم الأداء [ تقييم الأداء ]' },
  asset: { label: 'Asset description', en: 'Asset Description [ Asset Description ]', ar: 'وصف العهدة [ وصف العهدة ]' },
  reference: { label: 'Reference number', en: 'Reference Number [ Reference Number ]', ar: 'رقم المرجع [ رقم المرجع ]' },
};

const p = (en: string, ar: string): Block => ({ kind: 'p', text: { en, ar } });
const list = (...items: Bi[]): Block => ({ kind: 'list', items });
const item = (en: string, ar: string): Bi => ({ en, ar });
const sec = (en: string, ar: string, ...blocks: Block[]): Section => ({ heading: { en, ar }, blocks });
const sign = (en: string, ar: string): Bi => ({ en, ar });

export const templates: DocTemplate[] = [
  // ---------------------------------------------------------------- commercial & B2B
  {
    id: 'service-agreement', group: 'commercial', name: { en: 'Service Agreement', ar: 'عقد تقديم خدمات' }, stamp: true,
    sections: [
      sec('Parties and subject', 'الأطراف والموضوع',
        p('This Service Agreement is made on {date} between {company}, CR No. {cr} (the “Provider”), and {counterparty} (the “Client”).',
          'أُبرم عقد تقديم الخدمات هذا بتاريخ {date} بين {company}، السجل التجاري رقم {cr} («مقدم الخدمة»)، و{counterparty} («العميل»).'),
        p('The Provider agrees to deliver the following services: {scope}, in line with the specifications agreed in writing.',
          'يوافق مقدم الخدمة على تقديم الخدمات التالية: {scope}، وفقاً للمواصفات المتفق عليها كتابةً.')),
      sec('Fees and payment', 'الأتعاب والدفع',
        p('The Client shall pay {amount} riyals, plus VAT at 15% where applicable, on these terms: {payment}.',
          'يلتزم العميل بدفع مبلغ {amount} ريال سعودي، مضافاً إليه ضريبة القيمة المضافة بنسبة 15% عند الاقتضاء، وفق الشروط التالية: {payment}.')),
      sec('Term and termination', 'المدة والإنهاء',
        p('This Agreement runs from {start} to {end}. Either party may end it by giving {notice} written notice.',
          'تسري هذه الاتفاقية من {start} حتى {end}، ويجوز لأي من الطرفين إنهاؤها بإشعار كتابي مدته {notice}.'),
        p('Both parties shall keep confidential information confidential. This Agreement is governed by the laws of the Kingdom of Saudi Arabia.',
          'يلتزم الطرفان بالمحافظة على سرية المعلومات. وتخضع هذه الاتفاقية لأنظمة المملكة العربية السعودية.')),
    ],
    signatories: [sign('Provider', 'مقدم الخدمة'), sign('Client', 'العميل')],
  },
  {
    id: 'supply-contract', group: 'commercial', name: { en: 'Supply / Purchase Contract', ar: 'عقد توريد' }, stamp: true,
    sections: [
      sec('Parties and goods', 'الأطراف والبضائع',
        p('This Supply Contract is made on {date} between {company} (CR No. {cr}) (the “Supplier”) and {counterparty} (the “Buyer”).',
          'أُبرم عقد التوريد هذا بتاريخ {date} بين {company} (السجل التجاري رقم {cr}) («المورد»)، و{counterparty} («المشتري»).'),
        p('The Supplier shall supply the goods described as {scope}, in accordance with the agreed specifications and quantities.',
          'يلتزم المورد بتوريد البضائع الموصوفة كالتالي: {scope}، وفقاً للمواصفات والكميات المتفق عليها.')),
      sec('Price and delivery', 'الثمن والتسليم',
        p('Total price: {amount} riyals, plus 15% VAT (VAT No. {vat}). Payment terms: {payment}.',
          'إجمالي الثمن: {amount} ريال سعودي، مضافاً إليه ضريبة القيمة المضافة 15% (الرقم الضريبي {vat}). شروط الدفع: {payment}.'),
        p('Delivery shall be made to {address} on or before {end}.', 'يتم التسليم إلى {address} في موعد أقصاه {end}.')),
      sec('Warranty and governing law', 'الضمان والقانون الواجب التطبيق',
        p('The Supplier warrants that the goods conform to the specifications. The Buyer may reject non-conforming goods within {days} days of delivery.',
          'يضمن المورد مطابقة البضائع للمواصفات. يحق للمشتري رفض البضائع غير المطابقة خلال {days} يوماً من تاريخ التسليم.'),
        p('This Contract is governed by the laws of the Kingdom of Saudi Arabia.', 'يخضع هذا العقد لأنظمة المملكة العربية السعودية.')),
    ],
    signatories: [sign('Supplier', 'المورد'), sign('Buyer', 'المشتري')],
  },
  {
    id: 'mou', group: 'commercial', name: { en: 'Memorandum of Understanding – MOU', ar: 'مذكرة تفاهم' }, stamp: true,
    sections: [
      sec('Purpose', 'الغرض',
        p('{company} (CR No. {cr}) and {counterparty} record their intention to explore cooperation in: {scope}.',
          'تسجل {company} (السجل التجاري رقم {cr}) و{counterparty} نيتهما في استكشاف التعاون في: {scope}.'),
        p('This MOU expresses intent only. It is not a binding contract, except for the confidentiality and governing law clauses.',
          'تعبر هذه المذكرة عن النية فقط، ولا تُعد عقداً ملزماً، فيما عدا بندي السرية والقانون الواجب التطبيق.')),
      sec('Responsibilities', 'المسؤوليات',
        list(
          item('Each party nominates one contact person.', 'يعين كل طرف شخصاً واحداً للتواصل.'),
          item('Each party shares the information reasonably needed for the purpose.', 'يتبادل الطرفان المعلومات اللازمة بشكل معقول لتحقيق الغرض.'),
          item('Each party bears its own costs unless agreed otherwise in writing.', 'يتحمل كل طرف تكاليفه ما لم يتفقا كتابةً على خلاف ذلك.'),
        )),
      sec('Validity', 'السريان',
        p('This MOU is valid from {start} to {end} and is governed by the laws of the Kingdom of Saudi Arabia.',
          'تكون هذه المذكرة سارية من {start} إلى {end}، وتخضع لأنظمة المملكة العربية السعودية.')),
    ],
    signatories: [sign('Party A', 'الطرف الأول'), sign('Party B', 'الطرف الثاني')],
  },
  {
    id: 'nda', group: 'commercial', name: { en: 'Non-Disclosure Agreement – NDA', ar: 'اتفاقية عدم إفشاء المعلومات السرية' }, stamp: true,
    sections: [
      sec('Definition', 'التعريف',
        p('“Confidential Information” means all non-public information shared by {company} (CR No. {cr}) with {counterparty}, in any form, for the purpose of {purpose}.',
          '«المعلومات السرية» تعني كل معلومة غير معلنة تشاركها {company} (السجل التجاري رقم {cr}) مع {counterparty}، بأي شكل، لغرض {purpose}.')),
      sec('Obligations', 'الالتزامات',
        list(
          item('Use the information only for the stated purpose.', 'استخدام المعلومات لغرض الاتفاقية المحدد فقط.'),
          item('Do not disclose it to any third party without prior written consent.', 'عدم الإفصاح عنها لأي طرف ثالث دون موافقة كتابية مسبقة.'),
          item('Return or destroy all materials on request.', 'إعادة أو إتلاف جميع المواد عند الطلب.'),
        )),
      sec('Duration and governing law', 'المدة والقانون الواجب التطبيق',
        p('These obligations last for {duration} after discussions end on {end}. This Agreement is governed by the laws of the Kingdom of Saudi Arabia.',
          'تستمر هذه الالتزامات لمدة {duration} بعد انتهاء المباحثات في {end}. وتخضع هذه الاتفاقية لأنظمة المملكة العربية السعودية.')),
    ],
    signatories: [sign('Disclosing Party', 'الطرف المفصح'), sign('Receiving Party', 'الطرف المستلم')],
  },
  {
    id: 'subcontracting', group: 'commercial', name: { en: 'Subcontracting Agreement', ar: 'عقد مقاولات من الباطن' }, stamp: true,
    sections: [
      sec('Main contract', 'العقد الرئيسي',
        p('This Subcontract is made on {date} between {company} (CR No. {cr}) (the “Main Contractor”) and {counterparty} (the “Subcontractor”), under main contract reference {reference}.',
          'أُبرم عقد المقاولة من الباطن هذا بتاريخ {date} بين {company} (السجل التجاري رقم {cr}) («المقاول الرئيسي»)، و{counterparty} («المقاول من الباطن»)، بموجب العقد الرئيسي رقم {reference}.'),
        p('The Subcontractor shall perform: {scope}.', 'يلتزم المقاول من الباطن بتنفيذ: {scope}.')),
      sec('Price and payment', 'القيمة والدفع',
        p('Subcontract value: {amount} riyals, plus VAT where applicable. Payment terms: {payment}. Where the main contract provides for it, payment to the Subcontractor depends on the Main Contractor being paid for the same work.',
          'قيمة المقاولة: {amount} ريال سعودي، مضافاً إليها الضريبة عند الاقتضاء. شروط الدفع: {payment}. وعندما ينص العقد الرئيسي على ذلك، يرتبط دفع المستحقات للمقاول من الباطن بسداد المقاول الرئيسي عن الأعمال نفسها.')),
      sec('Liability and term', 'المسؤولية والمدة',
        p('The Subcontractor is responsible for the quality and safety of its work and for its workers’ compliance with Saudi labour regulations. The Subcontract runs from {start} to {end}.',
          'يتحمل المقاول من الباطن مسؤولية جودة أعماله وسلامتها، وامتثال عماله للأنظمة العمالية السعودية. تسري المقاولة من {start} حتى {end}.')),
    ],
    signatories: [sign('Main Contractor', 'المقاول الرئيسي'), sign('Subcontractor', 'المقاول من الباطن')],
  },
  {
    id: 'agency-distribution', group: 'commercial', name: { en: 'Agency / Distribution Agreement', ar: 'عقد وكالة تجارية / توزيع' }, stamp: true,
    sections: [
      sec('Appointment', 'التعيين',
        p('{company} (CR No. {cr}) appoints {counterparty} as its agent or distributor for {scope} in {city}.',
          'تعين {company} (السجل التجاري رقم {cr}) {counterparty} وكيلاً أو موزعاً لها لـ {scope} في {city}.'),
        p('Confirm with the Ministry of Commerce whether this arrangement must be registered as a commercial agency before it takes effect.',
          'يُرجى التحقق لدى وزارة التجارة مما إذا كان يجب تسجيل هذا الترتيب كوكالة تجارية قبل سريانه.')),
      sec('Commercial terms', 'الشروط التجارية',
        p('Commission or margin: {amount}. Payment and reporting: {payment}.', 'العمولة أو الهامش: {amount}. الدفع والتقارير: {payment}.'),
        p('Exclusivity: the agent or distributor shall not sell competing products in {city} during the term.',
          'الحصرية: لا يجوز للوكيل أو الموزع بيع منتجات منافسة في {city} خلال مدة الاتفاقية.')),
      sec('Term and governing law', 'المدة والقانون الواجب التطبيق',
        p('The Agreement runs from {start} to {end} and may be ended by {notice} written notice. It is governed by the laws of the Kingdom of Saudi Arabia.',
          'تسري الاتفاقية من {start} إلى {end}، ويجوز إنهاؤها بإشعار كتابي مدته {notice}. وتخضع لأنظمة المملكة العربية السعودية.')),
    ],
    signatories: [sign('Principal', 'الموكِّل'), sign('Agent / Distributor', 'الوكيل / الموزع')],
  },
  {
    id: 'promissory-note', group: 'commercial', name: { en: 'Promissory Note', ar: 'سند لأمر' }, stamp: true,
    sections: [
      sec('Promise to pay', 'تعهد بالسداد',
        p('For value received, the undersigned, {company} (CR No. {cr}), promises to pay to the order of {counterparty} the sum of {amount} riyals on {end} at {address}.',
          'مقابل قيمة استلمناها، نتعهد نحن الموقعين أدناه، {company} (السجل التجاري رقم {cr})، بأن ندفع لأمر {counterparty} مبلغ {amount} ريال سعودي في {end} لدى {address}.')),
      sec('Details', 'البيانات',
        list(
          item('Place of issue: {city}', 'مكان الإصدار: {city}'),
          item('Date of issue: {date}', 'تاريخ الإصدار: {date}'),
          item('Reference: {reference}', 'الرقم المرجعي: {reference}'),
        )),
      sec('Note', 'ملاحظة',
        p('A promissory note must contain the mandatory elements required by the Saudi Negotiable Instruments Law. Have it reviewed by counsel before issue.',
          'يجب أن يتضمن السند البيانات الإلزامية وفق نظام الأوراق التجارية السعودي. يُنصح بمراجعته قانونياً قبل إصداره.')),
    ],
    signatories: [sign('Issuer (authorized signatory)', 'المُصدِر (المفوض بالتوقيع)')],
  },
  {
    id: 'power-of-attorney', group: 'commercial', name: { en: 'Power of Attorney – POA', ar: 'وكالة شرعية (تفويض رسمي)' }, stamp: true,
    sections: [
      sec('Grant of authority', 'منح الوكالة',
        p('I, {company} (CR No. {cr}), hereby appoint {counterparty} (ID/Iqama No. {id}) as my attorney to act on my behalf for: {scope}.',
          'أنا {company} (السجل التجاري رقم {cr})، أوكل بموجب هذا {counterparty} (رقم الهوية/الإقامة {id}) وكيلاً عني للقيام بما يلي: {scope}.')),
      sec('Limits', 'الحدود',
        p('This authority is limited to the acts stated above and expires on {end}. It does not allow the attorney to sell or mortgage company assets unless this is expressly stated.',
          'تقتصر هذه الوكالة على الأعمال المذكورة أعلاه وتنتهي في {end}، ولا تخول الوكيل بيع أصول الشركة أو رهنها ما لم يُنص على ذلك صراحة.')),
      sec('Formalities', 'الإجراءات',
        p('This power of attorney must be notarized at a Notary Public (كتابة العدل) to take legal effect.',
          'يجب توثيق هذه الوكالة لدى كاتب العدل لتكون نافذة قانونياً.')),
    ],
    signatories: [sign('Principal', 'الموكِّل'), sign('Attorney', 'الوكيل')],
  },
  {
    id: 'authorization-letter', group: 'commercial', name: { en: 'Authorization Letter', ar: 'خطاب تفويض' }, stamp: true,
    sections: [
      sec('Authorization', 'التفويض',
        p('To whom it may concern,', 'إلى من يهمه الأمر،'),
        p('{company} (CR No. {cr}) authorizes {employee} (ID/Iqama No. {id}) to act on its behalf for: {scope}.',
          'تفوض {company} (السجل التجاري رقم {cr}) السيد/السيدة {employee} (رقم الهوية/الإقامة {id}) للقيام نيابةً عنها بما يلي: {scope}.'),
        p('This authorization is valid from {start} until {end}.', 'يسري هذا التفويض من {start} حتى {end}.')),
    ],
    signatories: [sign('Authorized signatory', 'المفوض بالتوقيع')],
  },
  {
    id: 'quotation-invoice', group: 'commercial', name: { en: 'Official Quotation / Tax Invoice', ar: 'عرض سعر / فاتورة ضريبية' }, stamp: true,
    sections: [
      sec('Seller and buyer', 'البائع والمشتري',
        list(
          item('Seller: {company}, CR No. {cr}, VAT No. {vat}', 'البائع: {company}، السجل التجاري {cr}، الرقم الضريبي {vat}'),
          item('Buyer: {counterparty}', 'المشتري: {counterparty}'),
          item('Address: {address}', 'العنوان: {address}'),
          item('Date: {date}', 'التاريخ: {date}'),
          item('Reference: {reference}', 'المرجع: {reference}'),
        )),
      sec('Items and totals', 'البنود والإجماليات',
        list(
          item('Description: {scope}', 'الوصف: {scope}'),
          item('Quantity: {quantity}', 'الكمية: {quantity}'),
          item('Taxable amount: {amount} riyals', 'المبلغ الخاضع للضريبة: {amount} ريال'),
          item('VAT at 15%: {vat_amount} riyals', 'ضريبة القيمة المضافة 15%: {vat_amount} ريال'),
          item('Total payable: {total_amount} riyals', 'الإجمالي المستحق: {total_amount} ريال'),
        )),
      sec('Tax invoice requirements', 'متطلبات الفاتورة الضريبية',
        p('A tax invoice must show the seller’s VAT number, the issue date, the invoice number and the ZATCA e-invoice QR code. Issue it from an e-invoicing system that complies with ZATCA requirements.',
          'يجب أن تتضمن الفاتورة الضريبية الرقم الضريبي للبائع وتاريخ الإصدار ورقم الفاتورة ورمز الاستجابة السريعة للفوترة الإلكترونية وفق متطلبات هيئة الزكاة والضريبة والجمارك، وتُصدر من نظام فوترة إلكترونية متوافق معها.')),
    ],
    signatories: [sign('Authorized signatory', 'المفوض بالتوقيع')],
  },

  // ---------------------------------------------------------------- human resources & labour
  {
    id: 'job-offer', group: 'hr', name: { en: 'Job Offer Letter', ar: 'عرض وظيفي' }, stamp: true,
    sections: [
      sec('Offer', 'العرض',
        p('Dear {employee},', 'عزيزي/عزيزتي {employee}،'),
        p('We are pleased to offer you the position of {job} at {company} (CR No. {cr}), based in {city}, starting on {start}.',
          'يسرنا أن نعرض عليك وظيفة {job} لدى {company} (السجل التجاري رقم {cr})، في مقر العمل بمدينة {city}، ابتداءً من {start}.'),
        p('Basic monthly salary: {basic} riyals. Total monthly package: {total_salary} riyals, including the allowances in the attached schedule.',
          'الراتب الأساسي الشهري: {basic} ريال سعودي. إجمالي الحزمة الشهرية: {total_salary} ريال سعودي، بما فيها البدلات الواردة في الجدول المرفق.')),
      sec('Conditions', 'الشروط',
        list(
          item('A probation period applies, within the limit allowed by the Saudi Labor Law.', 'تطبق فترة تجربة وفق الحد المسموح به في نظام العمل السعودي.'),
          item('This offer depends on a valid ID/Iqama ({id}), GOSI registration and an electronically authenticated Qiwa contract.',
            'يخضع هذا العرض لصلاحية الهوية/الإقامة ({id}) والتسجيل في المؤسسة العامة للتأمينات الاجتماعية وتوثيق العقد إلكترونياً عبر منصة قوى.'),
          item('Please accept this offer by {date}.', 'يرجى قبول هذا العرض قبل {date}.'),
        )),
    ],
    signatories: [sign('Employer (HR)', 'صاحب العمل (الموارد البشرية)'), sign('Employee acceptance', 'قبول الموظف')],
  },
  {
    id: 'employment-contract', group: 'hr', name: { en: 'Employment Contract', ar: 'عقد عمل' }, stamp: true,
    sections: [
      sec('Parties and job', 'الأطراف والوظيفة',
        p('This Employment Contract is made on {date} between {company} (CR No. {cr}) (the “Employer”) and {employee} (ID/Iqama No. {id}) (the “Employee”).',
          'أُبرم عقد العمل هذا بتاريخ {date} بين {company} (السجل التجاري رقم {cr}) («صاحب العمل») و{employee} (رقم الهوية/الإقامة {id}) («الموظف»).'),
        p('The Employee is engaged as {job} in {city}. Start date: {start}. Duration: {duration}.',
          'يُعيَّن الموظف في وظيفة {job} بمدينة {city}. تاريخ المباشرة: {start}. المدة: {duration}.')),
      sec('Probation, hours and leave', 'فترة التجربة والدوام والإجازات',
        list(
          item('Probation: as permitted under the Saudi Labor Law.', 'فترة التجربة: وفق ما يسمح به نظام العمل السعودي.'),
          item('Working hours: no more than 8 hours a day and 48 hours a week, per the Saudi Labor Law.', 'ساعات العمل: بحد أقصى 8 ساعات يومياً و48 ساعة أسبوعياً وفق نظام العمل السعودي.'),
          item('Annual leave: as prescribed by the Saudi Labor Law.', 'الإجازة السنوية: وفق ما يقرره نظام العمل السعودي.'),
        )),
      sec('Remuneration and end of service', 'الأجر ونهاية الخدمة',
        p('Basic salary: {basic} riyals per month. Allowances: as listed in the attached schedule. Total: {total_salary} riyals.',
          'الراتب الأساسي: {basic} ريال سعودي شهرياً. البدلات: حسب الجدول المرفق. الإجمالي: {total_salary} ريال سعودي.'),
        p('End-of-service benefit and notice are calculated under the Saudi Labor Law. Notice period: {notice}. This Contract is governed by the laws of the Kingdom of Saudi Arabia.',
          'تُحسب مكافأة نهاية الخدمة ومدة الإشعار وفق نظام العمل السعودي. مدة الإشعار: {notice}. يخضع هذا العقد لأنظمة المملكة العربية السعودية.')),
    ],
    signatories: [sign('Employer', 'صاحب العمل'), sign('Employee', 'الموظف')],
  },
  {
    id: 'probation-evaluation', group: 'hr', name: { en: 'Probation Evaluation Form', ar: 'نموذج تقييم فترة التجربة' }, stamp: false,
    sections: [
      sec('Employee details', 'بيانات الموظف',
        list(
          item('Employee: {employee}', 'الموظف: {employee}'),
          item('ID/Iqama: {id}', 'رقم الهوية/الإقامة: {id}'),
          item('Job title: {job}', 'المسمى الوظيفي: {job}'),
          item('Start date: {start}', 'تاريخ المباشرة: {start}'),
          item('Evaluation date: {date}', 'تاريخ التقييم: {date}'),
        )),
      sec('Criteria (rate 1 = weak, 5 = excellent)', 'المعايير (1 = ضعيف، 5 = ممتاز)',
        list(
          item('☐1 ☐2 ☐3 ☐4 ☐5   Quality of work', '☐1 ☐2 ☐3 ☐4 ☐5   جودة العمل'),
          item('☐1 ☐2 ☐3 ☐4 ☐5   Attendance and punctuality', '☐1 ☐2 ☐3 ☐4 ☐5   الحضور والانضباط'),
          item('☐1 ☐2 ☐3 ☐4 ☐5   Teamwork', '☐1 ☐2 ☐3 ☐4 ☐5   العمل الجماعي'),
          item('☐1 ☐2 ☐3 ☐4 ☐5   Communication', '☐1 ☐2 ☐3 ☐4 ☐5   التواصل'),
          item('☐1 ☐2 ☐3 ☐4 ☐5   Learning and initiative', '☐1 ☐2 ☐3 ☐4 ☐5   التعلم والمبادرة'),
        )),
      sec('Recommendation', 'التوصية',
        list(
          item('☐ Confirm employment', '☐ تثبيت في الوظيفة'),
          item('☐ Extend probation (within the legal limit)', '☐ تمديد فترة التجربة (ضمن الحد النظامي)'),
          item('☐ End employment', '☐ إنهاء الخدمة'),
        ),
        p('Comments: {reason}', 'ملاحظات: {reason}')),
    ],
    signatories: [sign('Line manager', 'المدير المباشر'), sign('Human Resources', 'الموارد البشرية')],
  },
  {
    id: 'leave-application', group: 'hr', name: { en: 'Leave Application Form', ar: 'نموذج طلب إجازة' }, stamp: false,
    sections: [
      sec('Employee', 'الموظف',
        list(
          item('Employee: {employee} · ID/Iqama: {id}', 'الموظف: {employee} · رقم الهوية/الإقامة: {id}'),
          item('Job title: {job} · City: {city}', 'المسمى الوظيفي: {job} · المدينة: {city}'),
        )),
      sec('Leave request', 'طلب الإجازة',
        list(
          item('Type: ☐ Annual ☐ Sick ☐ Unpaid ☐ Other', 'النوع: ☐ سنوية ☐ مرضية ☐ بدون راتب ☐ أخرى'),
          item('From: {start}   To: {end}', 'من: {start}   إلى: {end}'),
          item('Number of days: {days}', 'عدد الأيام: {days}'),
          item('Reason (optional): {reason}', 'السبب (اختياري): {reason}'),
        ),
        p('Submitted on {date}.', 'قُدم بتاريخ {date}.')),
    ],
    signatories: [sign('Employee', 'الموظف'), sign('Direct manager', 'المدير المباشر'), sign('Human Resources', 'الموارد البشرية')],
  },
  {
    id: 'return-from-leave', group: 'hr', name: { en: 'Return from Leave Form', ar: 'نموذج مباشرة عمل بعد إجازة' }, stamp: false,
    sections: [
      sec('Confirmation', 'الإقرار',
        p('I, {employee} (ID/Iqama No. {id}), confirm that I returned to work at {company} on {date}, after leave from {start} to {end}.',
          'أنا {employee} (رقم الهوية/الإقامة {id})، أؤكد عودتي للعمل لدى {company} بتاريخ {date} بعد الإجازة الممتدة من {start} إلى {end}.')),
      sec('Record', 'السجل',
        list(
          item('Leave days taken: {days}', 'أيام الإجازة المستخدمة: {days}'),
          item('Remaining annual leave balance: {days}', 'رصيد الإجازة السنوية المتبقي: {days}'),
          item('Handover or notes: {reason}', 'ملاحظات أو تسليم العمل: {reason}'),
        )),
    ],
    signatories: [sign('Employee', 'الموظف'), sign('Human Resources', 'الموارد البشرية'), sign('Direct manager', 'المدير المباشر')],
  },
  {
    id: 'salary-certificate', group: 'hr', name: { en: 'Salary Certificate / Introduction Letter', ar: 'خطاب تعريف بالراتب' }, stamp: true,
    sections: [
      sec('Certification', 'الشهادة',
        p('To whom it may concern,', 'إلى من يهمه الأمر،'),
        p('This is to certify that {employee} (ID/Iqama No. {id}) has been employed by {company} (CR No. {cr}) as {job} since {start}.',
          'نفيد بأن {employee} (رقم الهوية/الإقامة {id}) يعمل لدى {company} (السجل التجاري رقم {cr}) بوظيفة {job} منذ {start}.'),
        p('Monthly basic salary: {basic} riyals. Total monthly salary: {total_salary} riyals.',
          'الراتب الأساسي الشهري: {basic} ريال سعودي. إجمالي الراتب الشهري: {total_salary} ريال سعودي.'),
        p('This certificate is issued at the employee’s request for: {reason}.', 'صدر هذا الخطاب بناءً على طلب الموظف لغرض: {reason}.')),
    ],
    signatories: [sign('Authorized HR signatory', 'المفوض من الموارد البشرية')],
  },
  {
    id: 'asset-handover', group: 'hr', name: { en: 'Asset Handover Form', ar: 'نموذج استلام عهدة' }, stamp: false,
    sections: [
      sec('Details', 'البيانات',
        list(
          item('Employee: {employee} · ID/Iqama: {id}', 'الموظف: {employee} · رقم الهوية/الإقامة: {id}'),
          item('Date of handover: {date}', 'تاريخ التسليم: {date}'),
        )),
      sec('Assets', 'العُهد',
        list(
          item('Asset description: {asset}', 'وصف العهدة: {asset}'),
          item('Serial or reference number: {reference}', 'الرقم التسلسلي أو المرجع: {reference}'),
          item('Condition: ☐ Good ☐ Damaged (describe below)', 'الحالة: ☐ جيدة ☐ تالفة (يُرجى الوصف أدناه)'),
          item('Notes: {reason}', 'ملاحظات: {reason}'),
        )),
    ],
    signatories: [sign('Issuing department', 'الجهة المسلِّمة'), sign('Employee receiving', 'الموظف المستلم')],
  },
  {
    id: 'warning-notice', group: 'hr', name: { en: 'Warning / Disciplinary Notice', ar: 'إنذار وظيفي / لفت نظر' }, stamp: true,
    sections: [
      sec('Notice', 'الإشعار',
        p('Dear {employee},', 'عزيزي/عزيزتي {employee}،'),
        p('This notice records a written warning regarding: {reason}, which occurred on {date}.',
          'يُسجَّل بهذا الإشعار إنذار كتابي بشأن: {reason}، وذلك بتاريخ {date}.'),
        p('You are required to {action} by {end}. A further breach may lead to disciplinary action under company policy and the Saudi Labor Law.',
          'يُطلب منك {action} في موعد أقصاه {end}. وقد يؤدي تكرار المخالفة إلى إجراء تأديبي وفق سياسة الشركة ونظام العمل السعودي.')),
      sec('Employee response', 'رد الموظف',
        p('Employee comments: ______________________________', 'ملاحظات الموظف: ______________________________'),
        list(item('☐ Acknowledged   ☐ Refused to sign (a witness is required)', '☐ تم الاطلاع   ☐ رفض التوقيع (يلزم شاهد)'))),
    ],
    signatories: [sign('Issuing manager', 'المدير المسؤول'), sign('Employee', 'الموظف'), sign('Witness', 'الشاهد')],
  },
  {
    id: 'promotion-letter', group: 'hr', name: { en: 'Promotion / Salary Increment Letter', ar: 'خطاب ترقية / تعديل راتب' }, stamp: true,
    sections: [
      sec('Change', 'التعديل',
        p('Dear {employee}, we are pleased to inform you of a change to your employment with {company} (CR No. {cr}), effective {start}.',
          'عزيزي/عزيزتي {employee}، يسرنا إبلاغك بتعديل في وضعك الوظيفي لدى {company} (السجل التجاري رقم {cr})، ساري المفعول من {start}.'),
        list(
          item('Position: from {current_job} to {job}', 'المسمى الوظيفي: من {current_job} إلى {job}'),
          item('Basic salary: from {current_salary} riyals to {basic} riyals', 'الراتب الأساسي: من {current_salary} ريال إلى {basic} ريال'),
        )),
      sec('Terms', 'الشروط',
        p('All other terms of your employment contract remain unchanged. Reason for the change: {reason}.',
          'تبقى جميع الشروط الأخرى لعقد عملك دون تغيير. سبب التعديل: {reason}.')),
    ],
    signatories: [sign('Employer', 'صاحب العمل'), sign('Employee acceptance', 'قبول الموظف')],
  },
  {
    id: 'resignation-letter', group: 'hr', name: { en: 'Resignation Letter', ar: 'خطاب استقالة' }, stamp: false,
    sections: [
      sec('Letter', 'الخطاب',
        p('To: {company} – Human Resources Department', 'إلى: {company} – إدارة الموارد البشرية'),
        p('I, {employee} (ID/Iqama No. {id}), working as {job}, hereby submit my resignation with effect from {end}.',
          'أنا {employee} (رقم الهوية/الإقامة {id})، أعمل بوظيفة {job}، أتقدم بموجب هذا باستقالتي اعتباراً من {end}.'),
        p('My notice period is {notice}. Reason (optional): {reason}.', 'مدة الإشعار: {notice}. السبب (اختياري): {reason}.')),
      sec('Handover', 'التسليم',
        p('I will hand over my duties and company assets before my last working day, and I agree that my final dues will be settled under the Saudi Labor Law.',
          'سأسلّم مهامي وعُهدي قبل آخر يوم عمل، وأوافق على تسوية مستحقاتي النهائية وفق نظام العمل السعودي.')),
    ],
    signatories: [sign('Employee', 'الموظف'), sign('HR acknowledgment', 'استلام الموارد البشرية')],
  },
  {
    id: 'termination-notice', group: 'hr', name: { en: 'Termination Notice', ar: 'إشعار إنهاء خدمات' }, stamp: true,
    sections: [
      sec('Notice', 'الإشعار',
        p('Dear {employee},', 'عزيزي/عزيزتي {employee}،'),
        p('{company} (CR No. {cr}) gives you notice that your employment as {job} will end with effect from {end}, for the following reason: {reason}.',
          'تُشعرك {company} (السجل التجاري رقم {cr}) بإنهاء خدمتك بوظيفة {job} اعتباراً من {end}، للسبب التالي: {reason}.')),
      sec('Settlement', 'التسوية',
        list(
          item('Final salary and allowances due up to {end}', 'الراتب والبدلات المستحقة حتى {end}'),
          item('Unused annual leave: {days} days', 'رصيد الإجازة السنوية غير المستخدمة: {days} يوماً'),
          item('End-of-service benefit, calculated under the Saudi Labor Law', 'مكافأة نهاية الخدمة، وفق نظام العمل السعودي'),
          item('Return of company assets listed in the handover form', 'إعادة العُهد المدرجة في نموذج الاستلام'),
        ),
        p('This termination must follow the grounds and procedures set by the Saudi Labor Law. Obtain legal review before issuing.',
          'يجب أن يستند الإنهاء إلى الأسباب والإجراءات التي يحددها نظام العمل السعودي. يُرجى مراجعته قانونياً قبل الإصدار.')),
    ],
    signatories: [sign('Employer', 'صاحب العمل'), sign('Employee acknowledgment', 'إقرار الموظف'), sign('Human Resources', 'الموارد البشرية')],
  },
  {
    id: 'experience-certificate', group: 'hr', name: { en: 'Experience Certificate', ar: 'شهادة خبرة' }, stamp: true,
    sections: [
      sec('Certification', 'الشهادة',
        p('To whom it may concern,', 'إلى من يهمه الأمر،'),
        p('{company} (CR No. {cr}) certifies that {employee} (ID/Iqama No. {id}) worked with us as {job} in {city} from {start} to {end}.',
          'تشهد {company} (السجل التجاري رقم {cr}) بأن {employee} (رقم الهوية/الإقامة {id}) عمل لدينا بوظيفة {job} في {city} من {start} حتى {end}.'),
        p('Overall performance: {rating}.', 'التقييم العام للأداء: {rating}.'),
        p('This certificate is issued at the employee’s request.', 'صدرت هذه الشهادة بناءً على طلب الموظف.')),
    ],
    signatories: [sign('Human Resources', 'الموارد البشرية')],
  },
  {
    id: 'employee-clearance', group: 'hr', name: { en: 'Employee Clearance Form', ar: 'نموذج إخلاء طرف' }, stamp: true, fingerprint: true,
    sections: [
      sec('Employee', 'الموظف',
        list(
          item('Employee: {employee} · ID/Iqama: {id}', 'الموظف: {employee} · رقم الهوية/الإقامة: {id}'),
          item('Last working day: {end}', 'آخر يوم عمل: {end}'),
        )),
      sec('Departmental clearance (each department signs and dates)', 'إخلاء الطرف من الإدارات (توقّع كل إدارة وتؤرخ)',
        list(
          item('☐ Direct manager: handover of work completed', '☐ المدير المباشر: تم تسليم العمل'),
          item('☐ IT: devices and access accounts disabled', '☐ تقنية المعلومات: إلغاء الأجهزة وحسابات الوصول'),
          item('☐ Finance: advances, loans and expense claims settled', '☐ المالية: تسوية السلف والقروض والمصروفات'),
          item('☐ Administration: access cards and assets returned', '☐ الإدارة: إعادة بطاقات الدخول والعُهد'),
          item('☐ HR: GOSI closure and Muqeem cancellation initiated', '☐ الموارد البشرية: بدء إجراءات إغلاق التأمينات وإلغاء الإقامة'),
        )),
    ],
    signatories: [sign('Employee', 'الموظف'), sign('Human Resources', 'الموارد البشرية')],
  },
  {
    id: 'final-settlement', group: 'hr', name: { en: 'Final Settlement / Release Form', ar: 'مخالصة نهائية' }, stamp: true, fingerprint: true,
    sections: [
      sec('Acknowledgment', 'الإقرار',
        p('I, {employee} (ID/Iqama No. {id}), acknowledge receipt of {total_amount} riyals from {company} (CR No. {cr}) as full and final settlement of all my entitlements arising from my employment, which ended on {end}.',
          'أقر أنا {employee} (رقم الهوية/الإقامة {id}) باستلام مبلغ {total_amount} ريال سعودي من {company} (السجل التجاري رقم {cr}) تسوية نهائية وكاملة لجميع مستحقاتي الناشئة عن عملي، والذي انتهى بتاريخ {end}.')),
      sec('Components', 'المكونات',
        list(
          item('Salary due up to {end}', 'الراتب المستحق حتى {end}'),
          item('Unused leave: {days} days', 'الإجازة غير المستخدمة: {days} يوماً'),
          item('End-of-service benefit', 'مكافأة نهاية الخدمة'),
          item('Other dues: {amount} riyals', 'مستحقات أخرى: {amount} ريال'),
        )),
      sec('Release', 'إخلاء الذمة',
        p('I confirm that I have no further claims against the company arising from my employment, without prejudice to rights that cannot be waived under the Saudi Labor Law. Have the settlement reviewed by counsel before issue.',
          'أؤكد أنه لا توجد لدي مطالبات أخرى تجاه الشركة ناشئة عن عملي، مع عدم المساس بالحقوق التي لا يجوز التنازل عنها بموجب نظام العمل السعودي. يُرجى مراجعة المخالصة قانونياً قبل إصدارها.')),
    ],
    signatories: [sign('Employee', 'الموظف'), sign('Human Resources', 'الموارد البشرية'), sign('Witness', 'الشاهد')],
  },
];

/** Replace {key} with the entered value, or with the bracketed standard field for the language. */
export function fill(text: string, values: Record<string, string>, lang: Lang): string {
  return text.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = values[key]?.trim();
    if (value) return value;
    return fields[key]?.[lang] ?? `{${key}}`;
  });
}

/** Field keys a template uses, in the order they first appear. */
export function fieldsUsed(template: DocTemplate): string[] {
  const seen: string[] = [];
  const scan = (text: string) => { for (const m of text.matchAll(/\{(\w+)\}/g)) if (!seen.includes(m[1])) seen.push(m[1]); };
  for (const s of template.sections) for (const b of s.blocks) {
    if (b.kind === 'p') { scan(b.text.en); scan(b.text.ar); }
    else for (const i of b.items) { scan(i.en); scan(i.ar); }
  }
  return seen;
}

export interface Row { kind: 'heading' | 'text' | 'box'; en: string; ar: string }

/** Two-column rows (English left, Arabic right): content, then sign-off block. */
export function buildRows(template: DocTemplate, values: Record<string, string>): Row[] {
  const rows: Row[] = [];
  for (const s of template.sections) {
    rows.push({ kind: 'heading', en: s.heading.en, ar: s.heading.ar });
    for (const b of s.blocks) {
      if (b.kind === 'p') rows.push({ kind: 'text', en: fill(b.text.en, values, 'en'), ar: fill(b.text.ar, values, 'ar') });
      else for (const i of b.items) rows.push({ kind: 'text', en: fill(i.en, values, 'en'), ar: fill(i.ar, values, 'ar') });
    }
  }
  rows.push({ kind: 'heading', en: 'Sign-off', ar: 'الاعتماد والتوقيع' });
  for (const sig of template.signatories) {
    rows.push({ kind: 'heading', en: sig.en, ar: sig.ar });
    rows.push({ kind: 'text', en: 'Name: ______________________________', ar: 'الاسم: ______________________________' });
    rows.push({ kind: 'text', en: 'Designation: ______________________', ar: 'المسمى الوظيفي: ______________________' });
    rows.push({ kind: 'text', en: 'Signature: __________________   Date: ____________', ar: 'التوقيع: __________________   التاريخ: ____________' });
  }
  if (template.fingerprint) rows.push({ kind: 'box', en: 'Fingerprint (right thumb)', ar: 'بصمة الإبهام الأيمن' });
  if (template.stamp) rows.push({ kind: 'box', en: 'Official company stamp', ar: 'الختم الرسمي' });
  return rows;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Self-contained HTML file, ready to open in a browser, print to PDF, or open in Word. */
export function buildHtml(template: DocTemplate, values: Record<string, string>): string {
  const rows = buildRows(template, values);
  const body = rows.map(r => {
    if (r.kind === 'heading') return `<tr class="h"><td dir="ltr">${escapeHtml(r.en)}</td><td dir="rtl">${escapeHtml(r.ar)}</td></tr>`;
    if (r.kind === 'box') return `<tr><td dir="ltr">${escapeHtml(r.en)}<div class="box"></div></td><td dir="rtl">${escapeHtml(r.ar)}</td></tr>`;
    return `<tr><td dir="ltr">${escapeHtml(r.en)}</td><td dir="rtl">${escapeHtml(r.ar)}</td></tr>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(template.name.en)} – ${escapeHtml(template.name.ar)}</title>
<style>
body{font-family:Arial,"Noto Naskh Arabic",sans-serif;color:#192020;margin:32px;}
h1{font-size:20px;margin:0 0 4px;} h1 span{display:block;direction:rtl;font-size:18px;color:#475858;}
table{width:100%;border-collapse:collapse;margin-top:18px;}
th{background:#e9f0f0;text-align:left;padding:8px 10px;border:1px solid #c0cdcd;font-size:13px;}
th:last-child{direction:rtl;text-align:right;}
td{border:1px solid #c0cdcd;padding:8px 10px;vertical-align:top;font-size:13px;line-height:1.7;width:50%;}
td:first-child{direction:ltr;text-align:left;} td:last-child{direction:rtl;text-align:right;}
tr.h td{background:#f3f7f7;font-weight:700;}
.box{height:90px;border:1px dashed #838b96;margin-top:8px;}
@media print{body{margin:14mm;} tr{page-break-inside:avoid;}}
</style></head><body>
<h1>${escapeHtml(template.name.en)}<span>${escapeHtml(template.name.ar)}</span></h1>
<table><tbody>
${body}
</tbody></table>
<p style="font-size:11px;color:#5d7171;margin-top:18px">Template for review by counsel before use. Not legal advice. Replace bracketed fields before issue.</p>
</body></html>`;
}

/* ---------- Direct fill: segments that keep field keys, so the document can hold inputs ---------- */

export type Segment = { text: string } | { key: string };

/** Split "Date: {date}" into text and field-key segments. */
export function toSegments(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ key: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export interface SegmentRow { kind: 'heading' | 'text' | 'box'; en: Segment[]; ar: Segment[] }

/** Same structure as buildRows, but keeps field keys so the table can render inline inputs. */
export function buildSegmentRows(template: DocTemplate): SegmentRow[] {
  const plain = (en: string, ar: string, kind: SegmentRow['kind'] = 'text'): SegmentRow => ({ kind, en: [{ text: en }], ar: [{ text: ar }] });
  const rows: SegmentRow[] = [];
  for (const s of template.sections) {
    rows.push(plain(s.heading.en, s.heading.ar, 'heading'));
    for (const b of s.blocks) {
      if (b.kind === 'p') rows.push({ kind: 'text', en: toSegments(b.text.en), ar: toSegments(b.text.ar) });
      else for (const i of b.items) rows.push({ kind: 'text', en: toSegments(i.en), ar: toSegments(i.ar) });
    }
  }
  rows.push(plain('Sign-off', 'الاعتماد والتوقيع', 'heading'));
  for (const sig of template.signatories) {
    rows.push(plain(sig.en, sig.ar, 'heading'));
    rows.push(plain('Name: ______________________________', 'الاسم: ______________________________'));
    rows.push(plain('Designation: ______________________', 'المسمى الوظيفي: ______________________'));
    rows.push(plain('Signature: __________________   Date: ____________', 'التوقيع: __________________   التاريخ: ____________'));
  }
  if (template.fingerprint) rows.push(plain('Fingerprint (right thumb)', 'بصمة الإبهام الأيمن', 'box'));
  if (template.stamp) rows.push(plain('Official company stamp', 'الختم الرسمي', 'box'));
  return rows;
}
