import sys, os, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dochelp as H
import frontmatter as FM
import ch1, ch2, ch3, ch4, ch5, ch6, ch7

doc = H.new_document()
FM.cover(doc)
for f in (FM.declaration, FM.approval, FM.acknowledgement, FM.abstract):
    f(doc)
ch1.build(doc); ch2.build(doc); ch3.build(doc); ch4.build(doc)
ch5.build(doc); ch6.build(doc); ch7.build_ch7(doc)
ch7.build_references(doc); ch7.build_appendices(doc)

print("TABLES:", [n for n,_ in H.TABLES])
print()
print("FIGURES:", [n for n,_ in H.FIGURES])
