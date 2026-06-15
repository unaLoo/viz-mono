import os

def writeTime(outDir, count):
    os.makedirs(outDir, exist_ok=True)
    outFile = f'{outDir}{count}.txt'
    

    ogfx = open('97风暴潮Vx.txt')
    ogfy = open('97风暴潮Vy.txt')
    # ogf = open(file, 'r')
    outf = open(outFile, 'w')
    datax = ogfx.readlines()
    datay = ogfy.readlines()
    head = 'x   y   u   v'
    outf.write(str(len(datax) - 1) + '\n')
    outf.write(head + '\n')
    datax = datax[1:]
    datay = datay[1:]
    neededDATA = []

    uvIndexStart = count + 2

    # for line in data:
    for i in range(0, len(datax)):
        linex = datax[i]
        liney = datay[i]
        _linex = linex[0:].split()
        _liney = liney[0:].split()
        oneLine = []
        oneLine.append(_linex[0])  # 1,2
        oneLine.append(_linex[1])  # 1,2
        oneLine.append(_linex[uvIndexStart])  # 1,2
        oneLine.append(_liney[uvIndexStart])  # 2,3

        _lineString = ''
        for s in oneLine:
            _lineString = _lineString + s + '   '

        neededDATA.append(_lineString.strip() + '\n')

    outf.writelines(neededDATA)

    ogfx.close()
    ogfy.close()
    outf.close()


for i in range(0, 6):
    writeTime('./output/', count=i)
    print(i)
