import { createCn } from 'cn/config'

/** 글자 토큰 목록 (tokens.css --text-*) */
export const TEXT_SIZES = ['title', 'field', 'strong', 'medium', 'body', 'sub-strong', 'sub-medium', 'sub', 'small', 'num-l', 'num-xl']
export const cn = createCn({ extend: { classGroups: { 'font-size': [{ text: TEXT_SIZES }] } } })
