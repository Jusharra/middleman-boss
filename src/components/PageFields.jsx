// The fields for a page's words, used by the Website Builder and by Quick Edit.
export function Field({ label, value, onChange, multiline = false, ...props }) {
  const Control = multiline ? 'textarea' : 'input'
  return <label>{label}<Control value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>
}

// Extra sections or questions on a page: a list of two-field blocks.
export function Blocks({ label, items = [], fields, onChange, max }) {
  const [first, second] = fields
  const set = (at, key, value) => onChange(items.map((item, index) => index === at ? { ...item, [key]: value } : item))
  return <fieldset className="builder-service"><legend>{label}</legend>
    {items.map((item, at) => <div className="builder-block" key={at}>
      <Field label={`${first[1]} ${at + 1}`} value={item[first[0]] || ''} onChange={(value) => set(at, first[0], value)} maxLength={240} />
      <Field label={`${second[1]} ${at + 1}`} value={item[second[0]] || ''} onChange={(value) => set(at, second[0], value)} multiline rows={3} maxLength={1500} />
      <button type="button" className="builder-remove-location" onClick={() => onChange(items.filter((_, index) => index !== at))}>Remove</button>
    </div>)}
    {items.length < max && <button type="button" className="btn ghost" onClick={() => onChange([...items, { [first[0]]: '', [second[0]]: '' }])}>Add one</button>}
  </fieldset>
}
export const sectionFields = [['heading', 'Section heading'], ['text', 'Section text']]
export const questionFields = [['question', 'Question'], ['answer', 'Answer']]

// The words of one page. `value` is what is typed so far, and `set(key, value)` saves one part.
export default function PageFields({ value = {}, heading, set }) {
  const faq = value.faq || { question: '', answer: '' }
  return <>
    <Field label="Page headline" value={value.headline || ''} onChange={(text) => set('headline', text)} maxLength={240} placeholder={heading} />
    <Field label="Page introduction" value={value.intro || ''} onChange={(text) => set('intro', text)} multiline rows={3} maxLength={1200} />
    <Field label="Local coverage" value={value.coverage || ''} onChange={(text) => set('coverage', text)} multiline rows={2} maxLength={1000} />
    <Blocks label="Page sections" items={value.sections} fields={sectionFields} max={8} onChange={(list) => set('sections', list)} />
    <Field label="Question" value={faq.question} onChange={(question) => set('faq', { ...faq, question })} maxLength={240} />
    <Field label="Answer" value={faq.answer} onChange={(answer) => set('faq', { ...faq, answer })} multiline rows={2} maxLength={1200} />
    <Blocks label="More questions" items={value.faqs} fields={questionFields} max={6} onChange={(list) => set('faqs', list)} />
    <fieldset className="builder-service"><legend>Stats</legend><p className="muted">A real number for this page only, with its source.</p>
      <Field label="Local stat or fact" value={value.stat || ''} onChange={(text) => set('stat', text)} multiline rows={2} maxLength={500} />
      <Field label="Stat source and date" value={value.statSource || ''} onChange={(text) => set('statSource', text)} maxLength={500} />
    </fieldset>
    <fieldset className="builder-service"><legend>Case study</legend><p className="muted">A real job: the problem, what was done and how it ended.</p>
      <Field label="Case study title" value={value.caseTitle || ''} onChange={(text) => set('caseTitle', text)} maxLength={240} />
      <Field label="Case study" value={value.caseText || ''} onChange={(text) => set('caseText', text)} multiline rows={3} maxLength={1800} />
    </fieldset>
    <Field label="Google title" value={value.title || ''} onChange={(text) => set('title', text)} maxLength={120} placeholder="Made from the headline when empty" />
    <Field label="Google description" value={value.description || ''} onChange={(text) => set('description', text)} multiline rows={2} maxLength={200} placeholder="Made from the introduction when empty" />
  </>
}
