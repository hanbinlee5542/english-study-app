import {material} from './materialSource'
import {indexGrammar} from '../content/grammarIndex'

export const {grammarFor,searchGrammar,grammarIndex}=indexGrammar(material.grammar,material.topics,new Map(material.patterns))
