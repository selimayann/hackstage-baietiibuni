// Owner: Onete. Planurile 2D ale festivalurilor, în afară de NIBIRU: doar adresele imaginilor, ca paginile mici să nu încarce toată harta.
import beach from './beach/plan.webp'
import cluj from './city/cluj-plan.webp'
import zenit from './city/zenit-plan.webp'
import crivat from './city/crivat-plan.webp'
import amurg from './city/amurg-plan.webp'
import uranus from './city/uranus-plan.webp'
import mercur from './city/mercur-plan.webp'
import terra from './city/terra-plan.webp'
import venus from './city/venus-plan.webp'

export const PLANS: Record<string, string | undefined> = { 'beach-please': beach, brumar: cluj, zenit, crivat, amurg, uranus, mercur, terra, venus }
